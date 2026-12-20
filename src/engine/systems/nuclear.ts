import { balance } from '../config.ts'
import { type Frame, clamp, emit, held, hostile } from '../frame.ts'
import type { Civ } from '../types.ts'
import { inRange } from './air.ts'
import { shift, treatyOf } from './diplomacy.ts'
import { bump, declare, warBetween } from './war.ts'

// pays for the programme, then builds warheads
export function arsenal(f: Frame) {
  const { world } = f
  if (!world.config.rules.nuclear) return
  for (const civ of world.civs) {
    const n = civ.nuclear
    if (!civ.alive || n.programme < 0) continue
    if (n.programme < 1) {
      const cost = Math.max(10, civ.stats.revenue * balance.programmeShare) * (civ.stats.uranium ? 0.5 : 1)
      if (civ.treasury < cost) continue
      civ.treasury -= cost
      n.programme += 1 / (balance.programmeYears * 4)
      if (n.programme < 1) continue
      n.programme = 1
      n.warheads = 1
      for (const other of world.civs) if (other.alive) other.council.alarm = true
      emit(f, 'nuclear_test', 3, [civ.id], civ.capital, `${civ.name} tests a nuclear weapon`)
      continue
    }
    if (n.warheads >= balance.warheadCap) continue
    if (world.treaties.some((t) => t.type === 'arms_limit' && t.parties.includes(civ.id))) continue
    n.stock += (balance.warheadRate * civ.policy.budget.military) / 100
    if (n.stock < 1 || civ.muster < balance.warheadCost) continue
    n.stock -= 1
    civ.muster -= balance.warheadCost
    n.warheads++
  }
}

// missiles reach anywhere, bombers fly from an air base
export function canReach(f: Frame, civ: Civ, target: number): boolean {
  if (civ.bonus.rocketry) return true
  if (!civ.bonus.air) return false
  return f.world.wings.some((w) => w.owner === civ.id && inRange(f.world, w.base, civ.bonus.air + 1).includes(target))
}

export function orderStrike(f: Frame, civ: Civ, target: number): boolean {
  const { world } = f
  const p = world.provinces[target]
  if (!world.config.rules.nuclear || !p || p.owner < 0 || p.owner === civ.id) return false
  const queued = world.launches.filter((l) => l.from === civ.id).length
  if (civ.nuclear.warheads - queued < 1 || !canReach(f, civ, target)) return false
  world.launches.push({ from: civ.id, target })
  return true
}

function detonate(f: Frame, from: Civ, target: number): number {
  const { world } = f
  const p = world.provinces[target]
  const victim = world.civs[p.owner]
  from.nuclear.warheads--
  if (!from.nuclear.used) {
    from.nuclear.used = true
    from.reputation = clamp(from.reputation - 40, -100, 100)
    for (const c of world.civs) if (c.alive && c.id !== from.id) shift(world, c.id, from.id, -25, -20)
  }
  if (!hostile(f, from.id, victim.id)) declare(f, from.id, victim.id)
  const war = warBetween(world, from.id, victim.id)
  if (war) {
    war.nuclear = true
    bump(f, war, from.id, 6)
  }
  const dead = Math.round(p.population * balance.blastDeaths)
  p.population -= dead
  p.buildings = { farms: 0, roads: 0, markets: 0, forts: 0 }
  p.fallout = 1
  p.crater = true
  p.unrest = Math.min(1, p.unrest + 0.3)
  for (const n of f.links[target]) world.provinces[n].fallout = Math.min(1, world.provinces[n].fallout + 0.3)
  for (const army of world.armies) if (army.province === target) army.strength = 0
  world.armies = world.armies.filter((a) => a.strength > 0)
  world.wings = world.wings.filter((w) => w.base !== target)
  world.strikes++
  world.soot++
  victim.exhaustion = Math.min(1, victim.exhaustion + 0.15)
  victim.council.alarm = true
  if (victim.capital === target) victim.stability = Math.max(0, victim.stability - 0.15)
  shift(world, victim.id, from.id, -80, -50)
  const place = world.map.cells[target].name
  emit(f, 'nuclear_strike', 3, [from.id, victim.id], target, `${from.name} destroys ${place} with a nuclear weapon`, {
    dead,
    war: war ? war.id : -1,
  })
  return victim.id
}

export function strikes(f: Frame) {
  const { world } = f
  const orders = world.launches
  world.launches = []
  const hits = new Map<number, number>()
  for (const { from, target } of orders) {
    const civ = world.civs[from]
    const p = world.provinces[target]
    if (!civ.alive || civ.nuclear.warheads < 1 || p.owner < 0 || p.owner === from || !canReach(f, civ, target)) continue
    const victim = detonate(f, civ, target)
    const key = victim * 4096 + from
    hits.set(key, (hits.get(key) ?? 0) + 1)
  }

  // the struck answer in the same tick, as their doctrine tells them
  for (const [key, count] of hits) {
    const victim = world.civs[Math.floor(key / 4096)]
    const striker = world.civs[key % 4096]
    if (!victim.alive || !striker.alive) continue
    const salvo = Math.min(victim.nuclear.warheads, victim.nuclear.doctrine === 'no_first_use' ? count : count * 2 + 2)
    const cities = held(f, striker.id)
      .filter((id) => !world.provinces[id].crater && canReach(f, victim, id))
      .sort((a, b) => world.provinces[b].population - world.provinces[a].population || a - b)
    for (const id of cities.slice(0, salvo)) detonate(f, victim, id)
  }

  world.soot *= balance.sootDecay
  if (world.winter > 0) world.winter--
  else if (world.soot >= world.config.rules.winterThreshold) {
    world.winter = balance.winterTicks
    emit(f, 'nuclear_winter', 3, [], -1, 'Soot from the burning cities dims the sun. Harvests fail across the world')
  }
}

// a rough count of what a strike on the target would bring back
export function deterrent(f: Frame, target: Civ): number {
  let warheads = target.nuclear.warheads
  for (const other of f.world.civs) {
    if (other.alive && other.id !== target.id && treatyOf(f.world, target.id, other.id, 'alliance')) {
      warheads += other.nuclear.warheads * 0.5
    }
  }
  return warheads
}
