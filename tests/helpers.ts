import { type WorldConfig, defaultConfig, defaultRules } from '../src/engine/config.ts'
import { type History, record, startHistory } from '../src/engine/history.ts'
import { step } from '../src/engine/step.ts'
import type { Decision, World } from '../src/engine/types.ts'
import { generateWorld } from '../src/worldgen/index.ts'

export function makeWorld(
  seed: string,
  rules: Partial<typeof defaultRules> = {},
  config: Partial<WorldConfig> = {},
): World {
  return generateWorld({ ...defaultConfig, ...config, seed, rules: { ...defaultRules, ...rules } })
}

export function run(
  world: World,
  years: number,
  each?: (world: World) => void,
  decisions: Record<number, Decision[]> = {},
): History {
  const history = startHistory(world)
  for (let i = 0; i < years * 4; i++) {
    record(history, world, step(world, decisions[world.tick]))
    if (each) each(world)
  }
  return history
}

export function leadChanges(history: History): number {
  let leader = -1
  let changes = -1
  for (const snap of history.snapshots) {
    const top = snap.civs.reduce((a, b) => (b.provinces > a.provinces ? b : a))
    if (top.id !== leader) {
      leader = top.id
      changes++
    }
  }
  return changes
}
