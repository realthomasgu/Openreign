import { balance } from '../engine/config.ts'
import type { World } from '../engine/types.ts'

export type MapMode = 'political' | 'terrain' | 'population' | 'wealth' | 'diplomacy' | 'war' | 'fallout'

export const mapModes: { id: MapMode; label: string }[] = [
  { id: 'political', label: 'Political' },
  { id: 'terrain', label: 'Terrain' },
  { id: 'population', label: 'Population' },
  { id: 'wealth', label: 'Wealth' },
  { id: 'diplomacy', label: 'Diplomacy' },
  { id: 'war', label: 'War fronts' },
  { id: 'fallout', label: 'Fallout' },
]

export const ramps = {
  population: ['#f0dfbd', '#e4c48d', '#d6a468', '#c17f49', '#a45a35', '#7c3a26'],
  wealth: ['#edefd4', '#d5deab', '#b4c685', '#8eaa63', '#668a48', '#436830'],
  fallout: ['#e6d58f', '#d6b659', '#c08a3b', '#a5552b', '#7a2b22'],
}

export type Standing = 'self' | 'war' | 'ally' | 'bond' | 'pact' | 'warm' | 'cool' | 'cold'

export const standings: Record<Standing, { label: string; colour: string }> = {
  self: { label: 'Selected realm', colour: '#3a352c' },
  war: { label: 'At war', colour: '#a8322a' },
  ally: { label: 'Ally', colour: '#2f6f6a' },
  bond: { label: 'Vassal or overlord', colour: '#8a6a2f' },
  pact: { label: 'Pact or trade', colour: '#86a86a' },
  warm: { label: 'Friendly', colour: '#c4cc98' },
  cool: { label: 'Indifferent', colour: '#cdc6b2' },
  cold: { label: 'Hostile', colour: '#d69a78' },
}

export function atWar(world: World, a: number, b: number): boolean {
  return world.wars.some(
    (w) => (w.attackers.includes(a) && w.defenders.includes(b)) || (w.attackers.includes(b) && w.defenders.includes(a)),
  )
}

export function fighting(world: World, civ: number): boolean {
  return world.wars.some((w) => w.attackers.includes(civ) || w.defenders.includes(civ))
}

// how civ `other` stands with civ `from`
export function standing(world: World, from: number, other: number): Standing {
  if (from === other) return 'self'
  if (atWar(world, from, other)) return 'war'
  const shared = world.treaties.filter((t) => t.parties.includes(from) && t.parties.includes(other))
  if (shared.some((t) => t.type === 'alliance' || t.type === 'coalition')) return 'ally'
  if (shared.some((t) => t.type === 'vassalage' || t.type === 'tribute')) return 'bond'
  if (shared.length > 0) return 'pact'
  const opinion = world.civs[from].relations[other]?.opinion ?? 0
  return opinion > 20 ? 'warm' : opinion < -20 ? 'cold' : 'cool'
}

// a rough copy of the engine's wealth sum, for the map alone
export function wealthOf(world: World, id: number): number {
  const p = world.provinces[id]
  const b = p.buildings
  return (
    world.map.cells[id].yields.wealth *
    Math.sqrt(p.population / 1000) *
    (1 + balance.market * b.markets + balance.road * b.roads) *
    (1 - 0.5 * p.unrest)
  )
}

export type Shaded = 'population' | 'wealth' | 'fallout'

export function isShaded(mode: MapMode): mode is Shaded {
  return mode === 'population' || mode === 'wealth' || mode === 'fallout'
}

// one ramp index per cell, -1 for no tint
export function shades(world: World, mode: Shaded): Int8Array {
  const { land } = world.map
  const steps = ramps[mode].length
  const bins = new Int8Array(world.map.cells.length).fill(-1)
  if (mode === 'fallout') {
    for (const id of land) {
      const level = world.provinces[id].fallout
      if (level >= 0.03) bins[id] = Math.min(steps - 1, Math.floor(level * steps))
    }
    return bins
  }
  const values = land.map((id) => (mode === 'population' ? world.provinces[id].population : wealthOf(world, id)))
  const top = values.reduce((a, b) => Math.max(a, b), 1)
  land.forEach((id, i) => {
    if (values[i] > 0) bins[id] = Math.min(steps - 1, Math.floor(Math.sqrt(values[i] / top) * steps))
  })
  return bins
}
