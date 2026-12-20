import type { WorldConfig } from '../engine/config.ts'
import type { Rng } from '../engine/rng.ts'
import type { Biome, Resource, WorldMap, Yields } from '../engine/types.ts'
import { round } from './num.ts'

const base: Record<Biome, Yields> = {
  ocean: { food: 0, materials: 0, wealth: 0 },
  coast: { food: 0, materials: 0, wealth: 0 },
  plains: { food: 5, materials: 2, wealth: 2 },
  forest: { food: 3, materials: 4, wealth: 1 },
  hills: { food: 2, materials: 4, wealth: 2 },
  mountains: { food: 1, materials: 4, wealth: 1 },
  desert: { food: 1, materials: 1, wealth: 1 },
  steppe: { food: 3, materials: 1, wealth: 1 },
  tundra: { food: 1, materials: 1, wealth: 1 },
  marsh: { food: 2, materials: 2, wealth: 1 },
}

const deposits: Partial<Record<Biome, [Resource, number][]>> = {
  plains: [['horses', 3], ['salt', 1], ['coal', 1]],
  forest: [['spice', 3], ['coal', 2], ['iron', 1]],
  hills: [['iron', 3], ['coal', 2], ['gold', 1], ['uranium', 1]],
  mountains: [['iron', 3], ['gold', 2], ['uranium', 2], ['coal', 1]],
  desert: [['oil', 3], ['salt', 2], ['gold', 1], ['uranium', 1]],
  steppe: [['horses', 4], ['oil', 1], ['salt', 1]],
  tundra: [['oil', 2], ['uranium', 1], ['iron', 1]],
  marsh: [['salt', 2], ['oil', 1], ['spice', 1]],
}

function deposit(rng: Rng, table: [Resource, number][]): Resource {
  let roll = rng.next() * table.reduce((sum, [, w]) => sum + w, 0)
  for (const [resource, weight] of table) {
    roll -= weight
    if (roll < 0) return resource
  }
  return table[0][0]
}

export function setYields(map: WorldMap, config: WorldConfig, rng: Rng) {
  for (const id of map.land) {
    const cell = map.cells[id]
    const b = base[cell.biome]
    const season = 0.55 + 0.6 * Math.min(cell.temperature, 0.75)
    cell.yields = {
      food: round(b.food * season * (cell.river > 0 ? 1.35 : 1) * rng.range(0.8, 1.2), 1),
      materials: round(b.materials * rng.range(0.8, 1.2), 1),
      wealth: round((b.wealth + (cell.river > 0 ? 0.5 : 0) + (cell.coastal ? 0.5 : 0)) * rng.range(0.8, 1.2), 1),
    }
    if (!rng.chance(0.14 * config.resources)) continue
    const found = deposit(rng, deposits[cell.biome]!)
    if (found === 'spice' && cell.temperature < 0.55) continue
    cell.resource = found
  }
}
