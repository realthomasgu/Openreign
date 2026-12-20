import type { Rules, WorldConfig } from '../engine/config.ts'

type Preset<T> = { id: string; label: string; hint: string; patch: Partial<T> }

export const worldPresets: Preset<WorldConfig>[] = [
  {
    id: 'continents',
    label: 'Continents',
    hint: 'Three landmasses, a third of the map dry',
    patch: { continents: 3, landRatio: 0.34, mapSize: 'medium', provinces: 600 },
  },
  {
    id: 'pangaea',
    label: 'Pangaea',
    hint: 'One great landmass',
    patch: { continents: 1, landRatio: 0.42, mapSize: 'medium', provinces: 600 },
  },
  {
    id: 'isles',
    label: 'Islands',
    hint: 'Many small shores and long straits',
    patch: { continents: 6, landRatio: 0.24, mapSize: 'medium', provinces: 500 },
  },
  {
    id: 'vast',
    label: 'Vast',
    hint: 'A large map with 1,200 provinces',
    patch: { continents: 4, landRatio: 0.36, mapSize: 'large', provinces: 1200 },
  },
]

export const realmPresets: Preset<WorldConfig>[] = [
  { id: 'duel', label: 'Duel', hint: 'Two realms', patch: { civs: 2, placement: 'spread' } },
  { id: 'few', label: 'Few', hint: 'Four realms with room to grow', patch: { civs: 4, placement: 'spread' } },
  { id: 'eight', label: 'Eight', hint: 'Eight realms, spread out', patch: { civs: 8, placement: 'spread' } },
  {
    id: 'crowd',
    label: 'Crowded',
    hint: 'Sixteen realms packed together',
    patch: { civs: 16, placement: 'clustered' },
  },
]

export const rulePresets: Preset<Rules>[] = [
  { id: 'balanced', label: 'Balanced', hint: 'Default rules', patch: {} },
  {
    id: 'war',
    label: 'Age of War',
    hint: 'Cheap wars, fast colonies',
    patch: { warCost: 0.5, colonisation: 1.5, tradeYield: 0.7 },
  },
  {
    id: 'merchants',
    label: 'Merchant Princes',
    hint: 'Rich trade, costly wars, quick learning',
    patch: { tradeYield: 2, warCost: 1.8, techSpeed: 1.3 },
  },
  {
    id: 'fragile',
    label: 'Fragile Empires',
    hint: 'Heavy administration, restless provinces, short reigns',
    patch: { adminCost: 1.6, rebellion: 1.8, lifespan: 0.7 },
  },
  {
    id: 'peace',
    label: 'Long Peace',
    hint: 'Wars hurt, revolts are rare, few disasters',
    patch: { warCost: 2.5, rebellion: 0.5, shocks: 0.5 },
  },
  {
    id: 'chaos',
    label: 'Chaos',
    hint: 'Plagues, revolts and short lives',
    patch: { shocks: 3, rebellion: 2.2, warCost: 0.6, lifespan: 0.6 },
  },
  {
    id: 'atomic',
    label: 'Atomic Standoff',
    hint: 'Starts in the Modern Age with the bomb close',
    patch: { startEra: 5, startYear: 1900, endYear: 2250 },
  },
]
