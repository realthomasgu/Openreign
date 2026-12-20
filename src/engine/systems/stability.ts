import { balance, governments } from '../config.ts'
import { type Frame, clamp, emit, held } from '../frame.ts'
import { raise } from './armies.ts'
import { foodCap } from './economy.ts'
import { warsOf } from './war.ts'

export function stability(f: Frame) {
  const { world } = f
  const tick = world.tick
  const rate = balance.revolt * world.config.rules.rebellion
  const guarded = new Set<number>()
  const risen = world.civs.map(() => 0)
  for (const army of world.armies) {
    if (army.owner >= 0) guarded.add(army.province * 4096 + army.owner)
    else risen[army.against]++
  }

  for (const civ of world.civs) {
    if (!civ.alive) continue
    const land = held(f, civ.id)
    const s = civ.stats
    const overload = clamp(s.load / s.capacity - 1, 0, 2)
    const shared =
      0.06 +
      0.12 * Math.min(1.5, overload) +
      (civ.policy.tax - 0.3) * 0.8 +
      (1 - civ.stability) * 0.3 +
      civ.exhaustion * 0.1 -
      (civ.golden > tick ? 0.1 : 0)
    let sum = 0
    for (const id of land) {
      const p = world.provinces[id]
      const foreign = p.culture !== civ.culture
      let aim = shared + Math.min(0.2, p.remote * 0.012) * (1 - 0.1 * Math.min(5, p.buildings.roads))
      if (foreign) {
        aim += 0.1 + 0.1 * civ.personality.xenophobia
        const age = tick - p.heldSince
        if (age < 80) aim += 0.15 * (1 - age / 80)
        // a foreign province takes up its ruler's ways in time
        else if (f.rng.chance(0.0015)) p.culture = civ.culture
      }
      if (p.occupier >= 0) aim += 0.15
      if (p.population > foodCap(world, id) * 1.02) aim += 0.15
      aim -= 0.04 * p.buildings.forts
      if (guarded.has(id * 4096 + civ.id)) aim -= 0.15
      if (id === civ.capital) aim -= 0.1
      p.unrest = clamp(p.unrest + (aim - p.unrest) * 0.05, 0, 1)
      sum += p.unrest

      if (p.unrest <= 0.45 || id === civ.capital || p.occupier >= 0 || risen[civ.id] >= 3) continue
      if (!f.rng.chance((p.unrest - 0.45) * rate)) continue
      if (world.armies.some((a) => a.owner < 0 && a.province === id)) continue
      // angry neighbours send men too
      let rebels = 0
      for (const n of [id, ...f.links[id]]) {
        const q = world.provinces[n]
        if (q.owner !== civ.id || (n !== id && q.unrest < 0.4)) continue
        const joined = Math.round(q.population * 0.05 * (0.5 + q.unrest))
        q.population -= joined
        rebels += joined
      }
      if (rebels < balance.minArmy) continue
      raise(world, -1, id, rebels, civ.id)
      risen[civ.id]++
      civ.council.alarm = true
      emit(f, 'revolt', 1, [civ.id], id, `${world.map.cells[id].name} rises against ${civ.name}`, { rebels })
    }

    const calm = land.length > 0 ? sum / land.length : 0
    const seat = world.provinces[civ.capital]
    let aim = 0.6 + governments[civ.government].stability + 0.3 * (civ.legitimacy - 0.5)
    aim -= 0.2 * civ.exhaustion + 0.4 * calm + 0.14 * overload
    aim -= civ.treasury < 0 ? 0.1 : 0
    aim -= (0.2 * s.occupied) / Math.max(1, s.provinces) + (seat.occupier >= 0 ? 0.1 : 0)
    aim += civ.golden > tick ? 0.1 : 0
    civ.stability = clamp(civ.stability + (aim - civ.stability) * 0.05, 0, 1)

    const shaky = civ.treasury < 0 || seat.occupier >= 0
    civ.legitimacy = clamp(civ.legitimacy + (shaky ? -0.004 : 0.002), 0, 0.95)
    if (warsOf(world, civ.id).length === 0) civ.exhaustion = Math.max(0, civ.exhaustion - 0.008)
  }
}
