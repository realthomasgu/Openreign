import { balance } from '../config.ts'
import { type Frame, held } from '../frame.ts'
import { foodCap } from './economy.ts'

export function population(f: Frame) {
  const { world } = f
  for (const id of world.map.land) {
    const p = world.provinces[id]
    const cap = foodCap(world, id)
    let people = p.population
    if (people > cap) {
      people -= (people - cap) * balance.famine
    } else {
      const rate = balance.growth * (p.owner >= 0 ? 1 + world.civs[p.owner].bonus.growth : 1)
      people += Math.max(1, people * rate * (1 - people / cap))
    }
    if (p.fallout > 0.02) {
      people -= people * 0.02 * p.fallout
      p.fallout *= balance.falloutDecay
    } else {
      p.fallout = 0
    }
    if (p.harvest < 1) p.harvest = Math.min(1, p.harvest + 0.03)
    p.population = Math.max(0, Math.round(people))
  }
}

// once a year people drift to the neighbour with the most room and trade
export function migrate(f: Frame) {
  const { world } = f
  const { cells } = world.map
  for (const civ of world.civs) {
    if (!civ.alive) continue
    for (const id of held(f, civ.id)) {
      const p = world.provinces[id]
      const full = p.population / Math.max(1, foodCap(world, id))
      let best = -1
      let bestPull = 0
      for (const n of f.links[id]) {
        const q = world.provinces[n]
        if (q.owner !== civ.id) continue
        const room = 1 - q.population / Math.max(1, foodCap(world, n))
        const pull = room * cells[n].yields.wealth * (1 + 0.2 * q.buildings.markets)
        if (room > 1 - full && pull > bestPull) {
          best = n
          bestPull = pull
        }
      }
      if (best < 0) continue
      const movers = Math.round(p.population * 0.01)
      p.population -= movers
      world.provinces[best].population += movers
    }
  }
}
