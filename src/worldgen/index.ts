import { type WorldConfig, mapSizes } from '../engine/config.ts'
import { makeRng } from '../engine/rng.ts'
import { blankProvince, prepare } from '../engine/setup.ts'
import type { Cell, World, WorldMap } from '../engine/types.ts'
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

  const world: World = {
    config,
    tick: 0,
    map,
    provinces: cells.map(blankProvince),
    cultures: [],
    civs: [],
    armies: [],
    wings: [],
    treaties: [],
    wars: [],
    proposals: [],
    launches: [],
    nextId: 1,
    strikes: 0,
    soot: 0,
    winter: 0,
    rng: stream('world').state,
  }
  settle(world, stream('civs'))
  prepare(world)
  return world
}
