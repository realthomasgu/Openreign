import { type Frame, emit, friendly, hostile } from '../frame.ts'
import type { AirWing, Army, World, WorldMap } from '../types.ts'
import { foes } from './armies.ts'
import { warsOf } from './war.ts'

const reachCache = new WeakMap<WorldMap, Map<number, number[]>>()

// land within a number of cell hops of a base, nearest first. Planes cross water.
export function inRange(world: World, base: number, range: number): number[] {
  let cache = reachCache.get(world.map)
  if (!cache) reachCache.set(world.map, (cache = new Map()))
  const key = base * 32 + range
  let found = cache.get(key)
  if (found) return found
  const { cells } = world.map
  const depth = new Map([[base, 0]])
  const queue = [base]
  found = []
  for (let i = 0; i < queue.length; i++) {
    const d = depth.get(queue[i])!
    if (cells[queue[i]].land) found.push(queue[i])
    if (d >= range) continue
    for (const n of cells[queue[i]].neighbours) {
      if (depth.has(n)) continue
      depth.set(n, d + 1)
      queue.push(n)
    }
  }
  cache.set(key, found)
  return found
}

type Camps = Map<number, Army[]>

function pickTarget(f: Frame, wing: AirWing, range: number, camps: Camps): { id: number; support: boolean } | null {
  const { world } = f
  let bomb = -1
  let bombScore = -1
  for (const id of inRange(world, wing.base, range)) {
    const here = camps.get(id) ?? []
    const ours = here.filter((a) => a.owner >= 0 && friendly(f, wing.owner, a.owner))
    if (ours.length > 0 && here.some((a) => ours.some((o) => foes(f, o, a)))) return { id, support: true }
    const p = world.provinces[id]
    const holder = p.occupier >= 0 ? p.occupier : p.owner
    if (holder < 0 || !hostile(f, wing.owner, holder)) continue
    const score = (here.length > 0 ? 4 : 0) + p.buildings.forts + (p.siege > 0 ? 3 : 0)
    if (score > bombScore) {
      bomb = id
      bombScore = score
    }
  }
  return bomb < 0 ? null : { id: bomb, support: false }
}

export function air(f: Frame) {
  const { world } = f
  f.support = new Map()
  if (world.wings.length === 0) return
  const camps: Camps = new Map()
  for (const army of world.armies) {
    const group = camps.get(army.province)
    if (group) group.push(army)
    else camps.set(army.province, [army])
  }
  for (const wing of world.wings) {
    wing.mission = -1
    wing.strength = Math.min(100, wing.strength + 4)
  }
  for (const wing of world.wings) {
    const civ = world.civs[wing.owner]
    if (wing.strength < 20 || warsOf(world, civ.id).length === 0) continue
    const target = pickTarget(f, wing, civ.bonus.air, camps)
    if (!target) continue
    wing.mission = target.id

    // enemy wings in range of the target rise to meet it
    for (const other of world.wings) {
      if (other.strength < 20 || !hostile(f, wing.owner, other.owner)) continue
      if (!inRange(world, other.base, world.civs[other.owner].bonus.air).includes(target.id)) continue
      const [mine, theirs] = [wing.strength, other.strength]
      wing.strength = Math.max(0, mine - theirs * 0.2 * f.rng.range(0.6, 1.4))
      other.strength = Math.max(0, theirs - mine * 0.2 * f.rng.range(0.6, 1.4))
    }
    const punch = wing.strength / 100
    if (target.support) {
      const key = target.id * 4096 + wing.owner
      f.support.set(key, (f.support.get(key) ?? 0) + 0.25 * punch)
      continue
    }
    const p = world.provinces[target.id]
    for (const army of camps.get(target.id) ?? []) {
      if (army.owner < 0 || !hostile(f, wing.owner, army.owner)) continue
      army.strength = Math.floor(army.strength * (1 - 0.03 * punch))
      army.morale = Math.max(0, army.morale - 0.05 * punch)
    }
    p.unrest = Math.min(1, p.unrest + 0.02 * punch)
    if (p.siege > 0) p.siege += 0.05 * punch
    if (!f.rng.chance(0.25 * punch)) continue
    const kinds = (['forts', 'markets', 'roads', 'farms'] as const).filter((k) => p.buildings[k] > 0)
    if (kinds.length === 0) continue
    p.buildings[kinds[0]]--
    if (kinds[0] === 'forts') {
      emit(
        f,
        'air',
        0,
        [wing.owner, p.owner],
        target.id,
        `${civ.name} bombers break the forts of ${world.map.cells[target.id].name}`,
      )
    }
  }
  world.wings = world.wings.filter((w) => w.strength > 5)
}
