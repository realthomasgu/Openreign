import { makeFrame } from './frame.ts'
import { regent } from './regent/orders.ts'
import { air } from './systems/air.ts'
import { march } from './systems/armies.ts'
import { census, measure } from './systems/census.ts'
import { collapse } from './systems/collapse.ts'
import { battles, sieges } from './systems/combat.ts'
import { construct } from './systems/construction.ts'
import { decide, summon } from './systems/decisions.ts'
import { upkeep } from './systems/diplomacy.ts'
import { produce, treasury } from './systems/economy.ts'
import { arsenal, strikes } from './systems/nuclear.ts'
import { migrate, population } from './systems/population.ts'
import { research } from './systems/research.ts'
import { rulers } from './systems/rulers.ts'
import { shocks } from './systems/shocks.ts'
import { stability } from './systems/stability.ts'
import { bury, unions, wars } from './systems/war.ts'
import type { Decision, Event, World } from './types.ts'

export type StepResult = { events: Event[]; councils: number[] }

// One season. Advances the world in place. All randomness comes from world.rng.
export function step(world: World, decisions: Decision[] = []): StepResult {
  const f = makeFrame(world)
  const newYear = world.tick % 4 === 0
  census(f)
  decide(f, decisions)
  if (newYear) shocks(f)
  produce(f)
  treasury(f)
  arsenal(f)
  population(f)
  if (newYear) migrate(f)
  research(f)
  construct(f)
  stability(f)
  collapse(f)
  if (newYear) {
    upkeep(f)
    unions(f)
  }
  march(f)
  air(f)
  battles(f)
  strikes(f)
  sieges(f)
  wars(f)
  bury(f)
  if (newYear) {
    rulers(f)
    for (const civ of world.civs) if (civ.alive) measure(f, civ)
  }
  census(f)
  regent(f)
  summon(f)
  world.tick++
  return { events: f.events, councils: f.councils }
}
