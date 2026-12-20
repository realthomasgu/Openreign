import type { Government, Personality } from './types.ts'

// bump when a change to the engine alters how a replay plays out
export const engineVersion = 1

export type MapSize = 'small' | 'medium' | 'large'
export type Climate = 'cold' | 'temperate' | 'hot'
export type Placement = 'spread' | 'clustered'

// what the owner fixed for one founding realm. The rest comes from the seed.
export type RealmSetup = {
  name?: string
  colour?: string
  government?: Government
  personality?: Personality
  prompt?: string
  // a connection id. Unset follows the world's choice.
  ai?: string
}

// the multipliers default to 1
export type Rules = {
  startEra: number
  startYear: number
  endYear: number
  shocks: number
  warCost: number
  techSpeed: number
  rebellion: number
  adminCost: number
  tradeYield: number
  lifespan: number
  colonisation: number
  nuclear: boolean
  winterThreshold: number
}

export type WorldConfig = {
  seed: string
  mapSize: MapSize
  provinces: number
  landRatio: number
  continents: number
  climate: Climate
  resources: number
  civs: number
  placement: Placement
  councilYears: number
  rules: Rules
  realms: RealmSetup[]
}

export const defaultRules: Rules = {
  startEra: 0,
  startYear: 1,
  endYear: 1000,
  shocks: 1,
  warCost: 1,
  techSpeed: 1,
  rebellion: 1,
  adminCost: 1,
  tradeYield: 1,
  lifespan: 1,
  colonisation: 1,
  nuclear: true,
  winterThreshold: 12,
}

export const defaultConfig: WorldConfig = {
  seed: 'openreign',
  mapSize: 'medium',
  provinces: 600,
  landRatio: 0.34,
  continents: 3,
  climate: 'temperate',
  resources: 1,
  civs: 8,
  placement: 'spread',
  councilYears: 5,
  rules: defaultRules,
  realms: [],
}

export const mapSizes: Record<MapSize, { width: number; height: number }> = {
  small: { width: 1280, height: 800 },
  medium: { width: 1600, height: 1000 },
  large: { width: 2240, height: 1400 },
}

export const eras = [
  'Bronze Age',
  'Iron Age',
  'Classical Age',
  'Middle Ages',
  'Industrial Age',
  'Modern Age',
  'Atomic Age',
]

export const balance = {
  maxCivs: 20,

  gold: 10,
  foodPerYield: 1500,
  tribalShare: 0.35,
  growth: 0.012,
  famine: 0.08,
  farm: 0.12,
  market: 0.1,
  road: 0.05,
  occupiedShare: 0.3,
  trade: 0.05,
  tributeRate: 0.15,
  vassalRate: 0.12,

  admin: 0.08,
  buildCost: 80,
  buildingUpkeep: 0.25,
  colonyCost: 60,
  colonyGap: 10,

  techCost: [4200, 10500, 14500, 19500, 14400, 5900, 9000],
  techPerProvince: 0.02,
  scienceBase: 0.4,
  scienceShare: 2.4,

  recruitCost: 0.1,
  armyUpkeep: 0.02,
  manpower: 0.05,
  lethality: 0.07,
  minArmy: 40,
  siege: 400,
  wingCost: 300,
  wingUpkeep: 6,
  oilPremium: 1.3,

  programmeYears: 12,
  programmeShare: 0.3,
  warheadRate: 0.25,
  warheadCost: 200,
  warheadCap: 60,
  blastDeaths: 0.8,
  falloutDecay: 0.985,
  sootDecay: 0.97,
  winterTicks: 40,
  winterFood: 0.5,

  revolt: 0.02,
  crisisTicks: 20,
  staleWar: 60,
  warWant: 1.7,
}

export const governments = {
  tribal: { admin: 20, stability: 0, crisis: 0.12 },
  monarchy: { admin: 30, stability: 0.05, crisis: 0.08 },
  republic: { admin: 26, stability: 0.08, crisis: 0.02 },
  theocracy: { admin: 26, stability: 0.1, crisis: 0.05 },
  empire: { admin: 60, stability: -0.05, crisis: 0.12 },
}
