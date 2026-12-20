import type { WorldConfig } from '../engine/config.ts'
import { step } from '../engine/step.ts'
import type { Decision, World } from '../engine/types.ts'
import { generateWorld } from '../worldgen/index.ts'

// a decision, or a change of ruler, applied before the step at `tick`
export type Entry = { tick: number; civ: number; ai?: string; decision?: Decision }

export function replay(config: WorldConfig, log: Entry[], ticks: number): World {
  const world = generateWorld(config)
  let next = 0
  while (world.tick < ticks) {
    const decisions: Decision[] = []
    while (next < log.length && log[next].tick === world.tick) {
      const entry = log[next++]
      if (entry.ai !== undefined) world.civs[entry.civ].ai = entry.ai
      if (entry.decision) decisions.push(entry.decision)
    }
    step(world, decisions)
  }
  return world
}
