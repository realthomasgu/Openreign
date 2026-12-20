import { governments } from '../config.ts'
import { type Frame, held, hops } from '../frame.ts'
import type { Civ } from '../types.ts'

export function quality(civ: Civ): number {
  return (1 + civ.bonus.army) * civ.stats.arms
}

export function census(f: Frame) {
  const { world } = f
  const { cells } = world.map
  const armies = world.civs.map(() => 0)
  const wings = world.civs.map(() => 0)
  for (const a of world.armies) if (a.owner >= 0) armies[a.owner] += a.strength
  for (const w of world.wings) wings[w.owner]++

  for (const civ of world.civs) {
    if (!civ.alive) continue
    const land = held(f, civ.id)
    const found = new Set<string>()
    let people = 0
    let occupied = 0
    let far = 0
    for (const id of land) {
      const p = world.provinces[id]
      people += p.population
      far += p.remote
      if (p.occupier >= 0) occupied++
      else if (cells[id].resource) found.add(cells[id].resource!)
    }
    const s = civ.stats
    const n = land.length
    s.provinces = n
    s.occupied = occupied
    s.population = people
    s.army = armies[civ.id]
    s.wings = wings[civ.id]
    s.load = (n + far / 8) * (1 + n / 150) * world.config.rules.adminCost
    s.capacity = governments[civ.government].admin * (1 + civ.bonus.admin)
    s.arms = 1 + (found.has('iron') ? 0.1 : 0) + (found.has('horses') ? 0.1 : 0)
    s.oil = found.has('oil')
    s.uranium = found.has('uranium')
    s.power = s.army * quality(civ) + people * 0.01 * (1 + civ.bonus.army)
  }
}

// hops from each civ's capital to its provinces
export function measure(f: Frame, civ: Civ) {
  const { world } = f
  const dist = hops(f, [civ.capital], () => true)
  for (const id of held(f, civ.id)) world.provinces[id].remote = dist[id] < 0 ? 30 : dist[id]
}
