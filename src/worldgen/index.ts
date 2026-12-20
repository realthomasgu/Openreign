import { type WorldConfig, mapSizes } from '../engine/config.ts'
import { makeRng } from '../engine/rng.ts'
import type { Cell, Province, World, WorldMap } from '../engine/types.ts'
import { settle } from './civs.ts'
import { carveRivers, setBiomes, setClimate } from './climate.ts'
import { raiseLand } from './land.ts'
import { linkSeaLanes } from './lanes.ts'
import { buildMesh } from './mesh.ts'
import { setYields } from './yields.ts'

export function generateWorld(config: WorldConfig): World {
  // one stream per stage, so a tweak to one stage leaves the others alone
  const stream = (stage: string) => makeRng(`${config.seed}/${stage}`)
  const { width, height } = mapSizes[config.mapSize]

  const mesh = buildMesh(stream('mesh'), width, height, Math.round(config.provinces / config.landRatio))
  const cells: Cell[] = mesh.map((m, id) => ({
    id,
    x: m.x,
    y: m.y,
    polygon: m.polygon,
    neighbours: m.neighbours,
    seaLanes: [],
    land: false,
    coastal: false,
    landmass: -1,
    elevation: 0,
    temperature: 0,
    moisture: 0,
    biome: 'ocean',
    river: 0,
    downstream: -1,
    yields: { food: 0, materials: 0, wealth: 0 },
    resource: null,
    name: '',
  }))
  const map: WorldMap = { width, height, cells, land: [], landmasses: [] }

  raiseLand(map, mesh, config, stream('land'))
  setClimate(map, config, stream('climate'))
  carveRivers(map)
  setBiomes(map)
  linkSeaLanes(map)
  setYields(map, config, stream('yields'))

  const provinces: Province[] = cells.map(() => ({ population: 0, owner: -1, culture: -1 }))
  const { cultures, civs } = settle(map, provinces, config, stream('civs'))

  return { config, tick: 0, map, provinces, cultures, civs, rng: stream('world').state }
}
