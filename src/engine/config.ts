export type MapSize = 'small' | 'medium' | 'large'
export type Climate = 'cold' | 'temperate' | 'hot'
export type Placement = 'spread' | 'clustered'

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
}

export const mapSizes: Record<MapSize, { width: number; height: number }> = {
  small: { width: 1280, height: 800 },
  medium: { width: 1600, height: 1000 },
  large: { width: 2240, height: 1400 },
}

export const eras = ['Bronze Age', 'Iron Age', 'Classical Age', 'Middle Ages', 'Industrial Age', 'Modern Age', 'Atomic Age']

export const balance = {
  maxCivs: 24,

  gold: 10,
  foodPerYield: 1500,
  tribalShare: 0.35,
  growth: 0.012,
  famine: 0.08,
  farm: 0.12,
  market: 0.12,
  road: 0.05,
  occupiedShare: 0.3,
  trade: 0.05,
  tributeRate: 0.15,
  vassalRate: 0.12,

  admin: 0.5,
  buildCost: 80,
  buildingUpkeep: 0.25,
  colonyCost: 60,
  colonyGap: 10,

  techCost: [70, 150, 320, 640, 1300, 2600, 5200],
  techPerProvince: 0.02,
  sciencePerGold: 0.5,
  sciencePerHead: 0.6,

  recruitCost: 0.1,
  armyUpkeep: 0.02,
  manpower: 0.05,
  lethality: 0.07,
  minArmy: 40,
  siege: 1600,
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

  revolt: 0.03,
  crisisTicks: 12,
  truceYears: 10,
  warWant: 2,
}

export const governments = {
  tribal: { admin: 8, stability: 0, crisis: 0.2 },
  monarchy: { admin: 14, stability: 0.05, crisis: 0.12 },
  republic: { admin: 13, stability: 0.08, crisis: 0.03 },
  theocracy: { admin: 12, stability: 0.1, crisis: 0.08 },
  empire: { admin: 22, stability: -0.05, crisis: 0.2 },
}
