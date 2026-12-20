import type { Briefing } from '../ai/briefing.ts'
import type { WorldConfig } from '../engine/config.ts'
import type { Reign, Snapshot } from '../engine/history.ts'
import type { Decision, Event, World } from '../engine/types.ts'
import type { Entry } from '../store/replay.ts'

// the parts of a world that change from tick to tick
export type State = Pick<
  World,
  'tick' | 'provinces' | 'civs' | 'armies' | 'wings' | 'treaties' | 'wars' | 'proposals' | 'winter'
>

// strict holds the clock for each council, adaptive lets a council run a year late
export type Pacing = 'adaptive' | 'strict'

// rule: the connection that rules realms the owner left alone. live: connections ready to answer.
export type Rule = { rule: string; live: string[]; pacing: Pacing; custom: string }

// a saved run to play back. Up to `jump` it runs at once, then at pace until `until`, then live.
export type Script = { log: Entry[]; until: number; jump: number }

// rate is seasons per second, 0 pauses
export type Command =
  | { type: 'start'; config: WorldConfig; rule: Rule; script?: Script }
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
      snapshots: Snapshot[]
      reigns: Reign[]
      held: boolean
      done: boolean
      // caught up on a saved run, too much at once for toasts
      quiet: boolean
    }
  | { type: 'council'; ask: Ask }
