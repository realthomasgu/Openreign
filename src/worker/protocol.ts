import type { Briefing, BriefingSize } from '../ai/briefing.ts'
import type { WorldConfig } from '../engine/config.ts'
import type { Decision, Event, World } from '../engine/types.ts'
import type { Entry } from '../store/replay.ts'

// the parts of a world that change from tick to tick
export type State = Pick<
  World,
  'tick' | 'provinces' | 'civs' | 'armies' | 'wings' | 'treaties' | 'wars' | 'proposals' | 'winter'
>

// strict holds the clock for each council, adaptive lets a council run a year late
export type Pacing = 'adaptive' | 'strict'

// rule: who rules each realm, 'regent' or a connection id
export type Rule = { rule: string; size: BriefingSize; pacing: Pacing; custom: string }

// rate is seasons per second, 0 pauses
export type Command =
  | { type: 'start'; config: WorldConfig; rule: Rule }
  | { type: 'pace'; rate: number }
  | { type: 'rule'; rule: Rule }
  | { type: 'decision'; decision: Decision }

export type Ask = Briefing & { civ: number; tick: number; ai: string }

// trend[civ] holds recent power samples, oldest first
export type Report =
  | { type: 'world'; world: World }
  | {
      type: 'frame'
      state: State
      events: Event[]
      trend: number[][]
      entries: Entry[]
      held: boolean
      done: boolean
    }
  | { type: 'council'; ask: Ask }
