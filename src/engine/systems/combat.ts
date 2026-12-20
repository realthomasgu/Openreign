import { balance } from '../config.ts'
import { type Frame, emit, friendly, hostile } from '../frame.ts'
import type { Army } from '../types.ts'
import { atHome, foes, open } from './armies.ts'
import { quality } from './census.ts'
import { uprising } from './collapse.ts'
import { bump, warBetween } from './war.ts'

const ground = { mountains: 1.5, hills: 1.3, forest: 1.2, marsh: 1.2 }

function byProvince(armies: Army[]): Map<number, Army[]> {
  const at = new Map<number, Army[]>()
  for (const army of armies) {
    const group = at.get(army.province)
    if (group) group.push(army)
    else at.set(army.province, [army])
  }
  return at
}

function grade(f: Frame, army: Army): number {
  const { civs } = f.world
  return army.owner < 0 ? quality(civs[army.against]) * 0.7 : quality(civs[army.owner])
}

function men(side: Army[]): number {
  return side.reduce((sum, a) => sum + a.strength, 0)
}

function retreat(f: Frame, army: Army) {
  const { world } = f
  let best = -1
  let bestScore = Infinity
  if (army.owner >= 0) {
    for (const n of f.links[army.province]) {
      if (!open(f, army.owner, n)) continue
      if (world.armies.some((o) => o.province === n && foes(f, army, o))) continue
      const score = (atHome(f, army.owner, n) ? 0 : 100) + world.provinces[n].remote
      if (score < bestScore) {
        best = n
        bestScore = score
      }
    }
  }
  if (best < 0) {
    army.strength = 0
    return
  }
  army.province = best
  army.path = []
  army.march = 0
  army.strength = Math.floor(army.strength * 0.9)
  army.morale = Math.max(0.3, army.morale)
}

function fight(f: Frame, id: number, group: Army[]) {
  const { world } = f
  let enemies: Army[] = []
  for (const a of group) {
    enemies = group.filter((b) => foes(f, a, b))
    if (enemies.length > 0) break
  }
  if (enemies.length === 0) return
  const side = group.filter((a) => !enemies.includes(a) && enemies.some((e) => foes(f, a, e)))
  const p = world.provinces[id]
  const holder = p.occupier >= 0 ? p.occupier : p.owner

  const power = (armies: Army[]) => {
    let sum = 0
    let air = 0
    for (const a of armies) {
      sum += a.strength * grade(f, a) * (0.4 + 0.6 * a.morale) * (a.supply > 0 ? 1 : 0.7)
      if (a.owner >= 0) air += f.support.get(id * 4096 + a.owner) ?? 0
    }
    if (holder >= 0 && armies.some((a) => a.owner >= 0 && friendly(f, a.owner, holder))) {
      const walls = 1 + 0.15 * p.buildings.forts * (1 + world.civs[holder].bonus.defence)
      sum *= (ground[world.map.cells[id].biome as keyof typeof ground] ?? 1) * walls
    }
    return sum * (1 + Math.min(0.6, air)) * f.rng.range(0.85, 1.15)
  }
  const [mine, theirs] = [Math.max(1, power(side)), Math.max(1, power(enemies))]
  const before = men(side) + men(enemies)

  const bleed = (armies: Army[], share: number) => {
    for (const a of armies) {
      const lost = Math.round(a.strength * Math.min(0.5, share))
      a.strength -= lost
      if (a.owner < 0) continue
      const civ = world.civs[a.owner]
      const felt = (lost / Math.max(500, civ.stats.population * 0.02)) * 0.25 * world.config.rules.warCost
      civ.exhaustion = Math.min(1, civ.exhaustion + felt)
    }
  }
  bleed(side, (balance.lethality * theirs) / mine)
  bleed(enemies, (balance.lethality * mine) / theirs)

  const [winners, losers] = mine >= theirs ? [side, enemies] : [enemies, side]
  const edge = Math.min(2.5, Math.max(mine, theirs) / Math.min(mine, theirs))
  for (const a of winners) a.morale = Math.min(1, a.morale + 0.02)
  for (const a of losers) a.morale = Math.max(0, a.morale - 0.1 * edge)
  const broken = losers.reduce((sum, a) => sum + a.morale, 0) / losers.length < 0.25
  if (!broken && men(losers) > 0.25 * men(winners)) return

  for (const a of losers) retreat(f, a)
  const [won, lost] = [winners[0], losers[0]]
  if (lost.owner < 0) {
    p.unrest = Math.min(p.unrest, 0.15)
    emit(
      f,
      'revolt',
      0,
      [won.owner],
      id,
      `${world.civs[won.owner].name} puts down the rising in ${world.map.cells[id].name}`,
    )
    return
  }
  if (won.owner < 0) return
  const war = warBetween(world, won.owner, lost.owner)
  if (war) bump(f, war, won.owner, 4)
  if (before < 400) return
  const [victor, beaten] = [world.civs[won.owner], world.civs[lost.owner]]
  emit(
    f,
    'battle',
    1,
    [won.owner, lost.owner],
    id,
    `${victor.name} defeats ${beaten.name} at ${world.map.cells[id].name}`,
    {
      war: war ? war.id : -1,
      men: before,
    },
  )
}

export function battles(f: Frame) {
  const { world } = f
  for (const [id, group] of byProvince(world.armies)) if (group.length > 1) fight(f, id, group)
  world.armies = world.armies.filter((a) => a.strength >= balance.minArmy)
}

export function sieges(f: Frame) {
  const { world } = f
  const active = new Set<number>()
  for (const [id, group] of byProvince(world.armies)) {
    const p = world.provinces[id]
    if (p.owner < 0) continue
    if (group.some((a) => group.some((b) => foes(f, a, b)))) {
      active.add(id)
      continue
    }
    const owner = world.civs[p.owner]
    const walls = 1 + p.buildings.forts * (1 + owner.bonus.defence)
    const need = (balance.siege + p.population * 0.15) * walls * (owner.capital === id ? 2 : 1)

    const rebels = group.find((a) => a.owner < 0 && a.against === p.owner)
    if (rebels) {
      active.add(id)
      p.siege += Math.min(0.5, rebels.strength / need / 4)
      if (p.siege >= 1) uprising(f, rebels)
      continue
    }

    const holder = p.occupier >= 0 ? p.occupier : p.owner
    const camp = group.filter((a) => a.owner >= 0 && hostile(f, a.owner, holder))
    if (camp.length === 0) continue
    active.add(id)
    const lead = camp.reduce((a, b) => (b.strength > a.strength ? b : a))
    const force = camp.reduce((sum, a) => sum + a.strength * (1 + world.civs[a.owner].bonus.siege), 0)
    p.siege += Math.min(0.5, force / need / 4)
    if (p.siege < 1) continue

    p.siege = 0
    const taker = world.civs[lead.owner]
    const freed = p.owner === taker.id || friendly(f, taker.id, p.owner)
    p.occupier = freed ? -1 : taker.id
    const place = world.map.cells[id].name
    const war = warBetween(world, taker.id, holder)
    if (freed) {
      if (war) bump(f, war, taker.id, 2)
      emit(f, 'siege', 1, [taker.id, holder], id, `${taker.name} retakes ${place}`)
      continue
    }
    const seat = owner.capital === id
    p.population = Math.round(p.population * 0.97)
    p.unrest = Math.min(1, p.unrest + 0.1)
    owner.council.alarm = true
    if (war) bump(f, war, taker.id, seat ? 12 : 3)
    const text = seat
      ? `${taker.name} captures ${place}, seat of ${owner.name}`
      : `${taker.name} takes ${place} from ${owner.name}`
    emit(f, 'siege', seat ? 2 : 1, [taker.id, p.owner], id, text, { war: war ? war.id : -1 })
  }
  for (const id of world.map.land) {
    const p = world.provinces[id]
    if (p.siege > 0 && !active.has(id)) p.siege = Math.max(0, p.siege - 0.1)
  }
  world.armies = world.armies.filter((a) => a.strength >= balance.minArmy)
}
