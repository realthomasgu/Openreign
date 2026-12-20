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

export type Province = {
  population: number
  owner: number
  culture: number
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

export type Ruler = { name: string; age: number; traits: string[] }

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
}

// provinces[i] holds the state of map.cells[i]. Sea cells keep an inert entry.
export type World = {
  config: WorldConfig
  tick: number
  map: WorldMap
  provinces: Province[]
  cultures: Culture[]
  civs: Civ[]
  rng: RngState
}
