import type { WorldConfig } from '../engine/config.ts'
import type { Event, World } from '../engine/types.ts'

// the parts of a world that change from tick to tick
export type State = Pick<World, 'tick' | 'provinces' | 'civs' | 'armies' | 'wings' | 'treaties' | 'wars' | 'winter'>

// rate is seasons per second, 0 pauses
export type Command = { type: 'start'; config: WorldConfig } | { type: 'pace'; rate: number }

// trend[civ] holds recent power samples, oldest first
export type Report =
  { type: 'world'; world: World } | { type: 'frame'; state: State; events: Event[]; trend: number[][]; done: boolean }
