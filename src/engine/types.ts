import type { WorldConfig } from './config.ts'
import type { Language } from './names/language.ts'
import type { RngState } from './rng.ts'

export type Biome =
  | 'ocean'
  | 'coast'
  | 'plains'
  | 'forest'
  | 'hills'
  | 'mountains'
  | 'desert'
  | 'steppe'
  | 'tundra'
  | 'marsh'

export type Resource = 'iron' | 'horses' | 'gold' | 'salt' | 'spice' | 'coal' | 'oil' | 'uranium'

export type Yields = { food: number; materials: number; wealth: number }

// Static geometry and terrain. Never changes after worldgen. Ids are array indexes, -1 means none.
export type Cell = {
  id: number
  x: number
  y: number
  polygon: number[]
  neighbours: number[]
  seaLanes: number[]
  land: boolean
  coastal: boolean
  landmass: number
  elevation: number
  temperature: number
  moisture: number
  biome: Biome
  river: number
  downstream: number
  yields: Yields
  resource: Resource | null
  name: string
}

export type WorldMap = {
  width: number
  height: number
  cells: Cell[]
  land: number[]
  landmasses: number[]
}

export type Buildings = { farms: number; roads: number; markets: number; forts: number }
export type Building = keyof Buildings

export type Province = {
  population: number
  owner: number
  // a civ at war with the owner that holds the province by force
  occupier: number
  culture: number
  unrest: number
  buildings: Buildings
  siege: number
  harvest: number
  heldSince: number
  // hops to the owner's capital
  remote: number
  fallout: number
  crater: boolean
}

export type Culture = {
  id: number
  name: string
  language: Language
}

export type Government = 'tribal' | 'monarchy' | 'republic' | 'theocracy' | 'empire'

export type Personality = {
  aggression: number
  expansionism: number
  honour: number
  greed: number
  piety: number
  xenophobia: number
  risk: number
  patience: number
}

export type Ruler = { name: string; age: number; traits: string[]; since: number }

export type Branch = 'farming' | 'trade' | 'statecraft' | 'war'

// summed from the civ's techs
export type Bonus = {
  food: number
  wealth: number
  materials: number
  research: number
  admin: number
  army: number
  defence: number
  siege: number
  growth: number
  trade: number
  move: number
  air: number
  rail: number
  oil: number
  fission: number
  rocketry: number
}

export type Budget = { military: number; infrastructure: number; research: number; reserves: number }
export type Stance = 'ally' | 'friendly' | 'neutral' | 'rival' | 'enemy'

export type Policy = {
  budget: Budget
  tax: number
  stances: Record<number, Stance>
  goals: string[]
  focus: Branch | null
}

export type Relation = { opinion: number; trust: number }

export type Doctrine = 'no_first_use' | 'retaliate' | 'first_strike'

// programme: -1 not begun, 0 to 1 under way, 1 done
export type Nuclear = { programme: number; warheads: number; stock: number; doctrine: Doctrine; used: boolean }

export type Project = { province: number; kind: Building }

// refreshed each tick by the census
export type Stats = {
  provinces: number
  occupied: number
  population: number
  army: number
  wings: number
  revenue: number
  military: number
  load: number
  capacity: number
  power: number
  arms: number
  oil: boolean
  uranium: boolean
}

export type Council = { next: number; last: number; alarm: boolean; asked: boolean }

export type Civ = {
  id: number
  name: string
  colour: string
  culture: number
  government: Government
  ruler: Ruler
  personality: Personality
  capital: number
  ai: string
  alive: boolean
  founded: number
  fell: number
  parent: number
  treasury: number
  muster: number
  works: number
  project: Project | null
  techs: string[]
  research: { tech: string; progress: number }
  bonus: Bonus
  policy: Policy
  relations: Record<number, Relation>
  reputation: number
  stability: number
  legitimacy: number
  exhaustion: number
  crisis: number
  golden: number
  colonyAt: number
  council: Council
  nuclear: Nuclear
  stats: Stats
}

// owner -1 marks rebels, and `against` names the civ they rose against
export type Army = {
  id: number
  owner: number
  against: number
  province: number
  strength: number
  morale: number
  supply: number
  path: number[]
  march: number
}

export type AirWing = { id: number; owner: number; base: number; strength: number; mission: number }

export type TreatyType =
  | 'trade'
  | 'non_aggression'
  | 'alliance'
  | 'coalition'
  | 'vassalage'
  | 'tribute'
  | 'arms_limit'
  | 'peace'

// vassalage and tribute: parties[0] receives, parties[1] pays
export type Treaty = {
  id: number
  type: TreatyType
  parties: [number, number]
  start: number
  end: number
  against: number
  span: number
}

export type Proposal = {
  id: number
  from: number
  to: number
  type: TreatyType
  against: number
  tick: number
  message: string
}

// score runs -100 to 100, positive when the attackers lead
export type War = {
  id: number
  name: string
  attackers: number[]
  defenders: number[]
  start: number
  score: number
  cause: string
  lastGain: number
  nuclear: boolean
}

export type Launch = { from: number; target: number }

export type EventType =
  | 'war'
  | 'peace'
  | 'battle'
  | 'siege'
  | 'conquest'
  | 'fall'
  | 'treaty'
  | 'betrayal'
  | 'tribute'
  | 'gift'
  | 'revolt'
  | 'secession'
  | 'collapse'
  | 'civil_war'
  | 'ruler'
  | 'coup'
  | 'reform'
  | 'tech'
  | 'era'
  | 'colony'
  | 'capital'
  | 'plague'
  | 'drought'
  | 'flood'
  | 'earthquake'
  | 'golden_age'
  | 'prophet'
  | 'discovery'
  | 'air'
  | 'nuclear_test'
  | 'nuclear_strike'
  | 'nuclear_winter'
  | 'dropped'

// weight 3 earns a toast, 2 leads the ticker, 1 fills it, 0 stays in the log
export type Event = {
  tick: number
  type: EventType
  weight: number
  actors: number[]
  province: number
  text: string
  data?: Record<string, number | string>
}

export type Action =
  | { type: 'declare_war'; target: number }
  | { type: 'propose_treaty'; target: number; treaty: TreatyType; against?: number }
  | { type: 'respond_proposal'; proposal: number; accept: boolean }
  | { type: 'break_treaty'; target: number; treaty: TreatyType }
  | { type: 'sue_for_peace'; target: number }
  | { type: 'demand_tribute'; target: number }
  | { type: 'send_gift'; target: number; amount: number }
  | { type: 'focus_research'; branch: Branch }
  | { type: 'set_tax'; rate: number }
  | { type: 'move_capital'; province: number }
  | { type: 'start_nuclear_programme' }
  | { type: 'set_nuclear_doctrine'; doctrine: Doctrine }
  | { type: 'nuclear_strike'; province: number }

// a council's output. `regent: true` asks the regent to rule in the council's place
export type Decision = {
  civ: number
  regent?: boolean
  budget?: Budget
  stances?: Record<number, Stance>
  goals?: string[]
  actions?: Action[]
  message?: string
  // read by people, not by the engine
  rationale?: string
  note?: string
}

// provinces[i] holds the state of map.cells[i]. Sea cells keep an inert entry.
export type World = {
  config: WorldConfig
  tick: number
  map: WorldMap
  provinces: Province[]
  cultures: Culture[]
  civs: Civ[]
  armies: Army[]
  wings: AirWing[]
  treaties: Treaty[]
  wars: War[]
  proposals: Proposal[]
  launches: Launch[]
  nextId: number
  strikes: number
  soot: number
  winter: number
  rng: RngState
}
