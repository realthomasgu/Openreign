export type MapSize = 'small' | 'medium' | 'large'
export type Climate = 'cold' | 'temperate' | 'hot'
export type Placement = 'spread' | 'clustered'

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
}

export const mapSizes: Record<MapSize, { width: number; height: number }> = {
  small: { width: 1280, height: 800 },
  medium: { width: 1600, height: 1000 },
  large: { width: 2240, height: 1400 },
}
