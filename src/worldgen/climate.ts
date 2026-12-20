import { createNoise2D } from 'simplex-noise'
import type { WorldConfig } from '../engine/config.ts'
import type { Rng } from '../engine/rng.ts'
import type { Biome, Cell, WorldMap } from '../engine/types.ts'
import { seaDistance } from './land.ts'
import { clamp, fbm, round } from './num.ts'

const warmth = { cold: -0.2, temperate: 0, hot: 0.18 }

export function setClimate(map: WorldMap, config: WorldConfig, rng: Rng) {
  const heat = createNoise2D(rng.next)
  const rain = createNoise2D(rng.next)
  const dist = seaDistance(map)
  const f = 2.5 / map.width
  for (const cell of map.cells) {
    const lat = 1 - Math.abs((2 * cell.y) / map.height - 1)
    const height = Math.max(0, cell.elevation)
    const temp = 0.2 + 0.72 * lat - 0.32 * height + warmth[config.climate] + 0.06 * heat(cell.x * f, cell.y * f)
    const dryBelt = Math.max(0, 1 - Math.abs(lat - 0.6) / 0.3) * 0.13
    const inland = Math.min(Math.max(dist[cell.id] - 1, 0), 7) * 0.04
    const wet = 0.56 + 0.44 * fbm(rain, cell.x * f, cell.y * f) - dryBelt - inland
    cell.temperature = round(clamp(temp, 0, 1), 3)
    cell.moisture = round(clamp(wet, 0, 1), 3)
  }
}

// Flood inward from the coast, lowest cell first, so each land cell drains to the sea.
export function carveRivers(map: WorldMap) {
  const { cells } = map
  const seen = cells.map(() => false)
  const frontier: number[] = []
  for (const id of map.land) {
    const cell = cells[id]
    const mouth = cell.neighbours.find((n) => !cells[n].land)
    if (mouth === undefined) continue
    cell.downstream = mouth
    seen[id] = true
    frontier.push(id)
  }

  const order: number[] = []
  while (frontier.length > 0) {
    let at = 0
    for (let i = 1; i < frontier.length; i++) {
      const a = cells[frontier[i]]
      const b = cells[frontier[at]]
      if (a.elevation < b.elevation || (a.elevation === b.elevation && a.id < b.id)) at = i
    }
    const id = frontier[at]
    frontier[at] = frontier[frontier.length - 1]
    frontier.pop()
    order.push(id)
    for (const n of cells[id].neighbours) {
      if (!cells[n].land || seen[n]) continue
      seen[n] = true
      cells[n].downstream = id
      frontier.push(n)
    }
  }

  const flow = cells.map(() => 0)
  for (let i = order.length - 1; i >= 0; i--) {
    const cell = cells[order[i]]
    flow[cell.id] += 0.3 + cell.moisture
    if (cells[cell.downstream].land) flow[cell.downstream] += flow[cell.id]
  }
  const least = Math.max(4, map.land.length / 100)
  for (const id of map.land) cells[id].river = flow[id] >= least ? round(flow[id] / least, 2) : 0
  // a river one cell long is no river
  for (const id of map.land) {
    const cell = cells[id]
    const fed = cell.neighbours.some((n) => cells[n].downstream === id && cells[n].river > 0)
    if (!fed && !cells[cell.downstream].land) cell.river = 0
  }
}

function landBiome(cell: Cell, hills: number, peaks: number): Biome {
  if (cell.elevation >= peaks) return 'mountains'
  if (cell.elevation >= hills) return 'hills'
  if (cell.temperature < 0.2) return 'tundra'
  if (cell.moisture < 0.3 && cell.temperature > 0.5) return 'desert'
  if (cell.moisture < 0.42) return 'steppe'
  if (cell.moisture > 0.7 && cell.elevation < 0.18 && (cell.river > 0 || cell.coastal)) return 'marsh'
  if (cell.moisture > 0.58) return 'forest'
  return 'plains'
}

export function setBiomes(map: WorldMap) {
  const heights = map.land.map((id) => map.cells[id].elevation).sort((a, b) => a - b)
  const hills = heights[Math.floor(heights.length * 0.76)]
  const peaks = heights[Math.floor(heights.length * 0.92)]
  for (const cell of map.cells) {
    if (cell.land) cell.biome = landBiome(cell, hills, peaks)
    else cell.biome = cell.neighbours.some((n) => map.cells[n].land) ? 'coast' : 'ocean'
  }
}
