import { balance } from '../config.ts'
import type { Frame } from '../frame.ts'
import { eraOf } from '../techs.ts'
import type { Civ } from '../types.ts'

export function buildCost(level: number): number {
  return (balance.buildCost * (level + 1) * (level + 2)) / 2
}

export function maxLevel(civ: Civ): number {
  return 2 + eraOf(civ)
}

export function construct(f: Frame) {
  const { world } = f
  for (const civ of world.civs) {
    const job = civ.project
    if (!civ.alive || !job) continue
    const p = world.provinces[job.province]
    if (p.owner !== civ.id || p.occupier >= 0) {
      civ.project = null
      continue
    }
    const cost = buildCost(p.buildings[job.kind])
    if (civ.works < cost) continue
    civ.works -= cost
    p.buildings[job.kind]++
    civ.project = null
  }
}
