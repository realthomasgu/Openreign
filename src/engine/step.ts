import { makeFrame } from './frame.ts'
import { census } from './systems/census.ts'
import type { Decision, Event, World } from './types.ts'

export type StepResult = { events: Event[]; councils: number[] }

// One season. Advances the world in place.
export function step(world: World, decisions: Decision[] = []): StepResult {
  const f = makeFrame(world)
  void decisions
  census(f)
  world.tick++
  return { events: f.events, councils: f.councils }
}
