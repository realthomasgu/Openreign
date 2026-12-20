import { balance } from '../config.ts'
import { type Frame, friendly, hostile } from '../frame.ts'
import type { Army, World } from '../types.ts'

export function raise(world: World, owner: number, province: number, strength: number, against = -1): Army {
  const army: Army = {
    id: world.nextId++,
    owner,
    against,
    province,
    strength: Math.round(strength),
    morale: 0.7,
    supply: 1,
    path: [],
    march: 0,
  }
  world.armies.push(army)
  return army
}

export function foes(f: Frame, a: Army, b: Army): boolean {
  if (a.owner < 0 && b.owner < 0) return false
  if (a.owner < 0) return b.owner === a.against
  if (b.owner < 0) return a.owner === b.against
  return hostile(f, a.owner, b.owner)
}

// may this civ's armies stand in the province
export function open(f: Frame, civ: number, id: number): boolean {
  const p = f.world.provinces[id]
  if (p.owner < 0 || p.owner === civ) return true
  if (p.occupier === civ) return true
  return friendly(f, civ, p.owner) || hostile(f, civ, p.owner)
}

// supplied on land held by the army's side
export function atHome(f: Frame, civ: number, id: number): boolean {
  const p = f.world.provinces[id]
  if (p.occupier >= 0) return p.occupier === civ || friendly(f, civ, p.occupier)
  return p.owner >= 0 && friendly(f, civ, p.owner)
}

const rough = { mountains: 2, marsh: 2, hills: 1.5, forest: 1.5, desert: 1.5, tundra: 1.5 }

function stepCost(f: Frame, army: Army, to: number): number {
  const { world } = f
  const cell = world.map.cells[to]
  let cost = rough[cell.biome as keyof typeof rough] ?? 1
  if (cell.seaLanes.includes(army.province)) cost = 2
  if (army.owner < 0) return cost
  const p = world.provinces[to]
  if (p.owner === army.owner && p.occupier < 0) {
    const civ = world.civs[army.owner]
    if (civ.bonus.rail) cost *= 0.4
    else cost *= 1 - Math.min(0.4, civ.bonus.move + 0.1 * p.buildings.roads)
  }
  return cost
}

export function march(f: Frame) {
  const { world } = f
  const blocked = new Set<number>()
  for (const a of world.armies) {
    for (const b of world.armies) {
      if (a.province === b.province && a !== b && foes(f, a, b)) blocked.add(a.id)
    }
  }
  for (const army of world.armies) {
    const civ = army.owner
    if (civ >= 0) {
      if (atHome(f, civ, army.province)) {
        army.supply = Math.min(1, army.supply + 0.25)
        if (!blocked.has(army.id)) army.morale = Math.min(1, army.morale + 0.04)
      } else {
        army.supply = Math.max(0, army.supply - 0.1)
        if (army.supply === 0) {
          army.strength = Math.floor(army.strength * 0.94)
          army.morale = Math.max(0.1, army.morale - 0.04)
        }
      }
    }
    if (blocked.has(army.id) || army.path.length === 0) {
      army.march = 0
      continue
    }
    army.march += 1
    while (army.path.length > 0) {
      const next = army.path[0]
      if (civ >= 0 && !open(f, civ, next)) {
        army.path = []
        break
      }
      const cost = stepCost(f, army, next)
      if (army.march < cost) break
      army.march -= cost
      army.province = next
      army.path.shift()
      // stop on meeting an enemy
      if (world.armies.some((o) => o.province === next && o !== army && foes(f, army, o))) {
        army.march = 0
        break
      }
    }
    if (army.path.length === 0) army.march = 0
  }
  world.armies = world.armies.filter((a) => a.strength >= balance.minArmy)
}
