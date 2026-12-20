import type { Cell, WorldMap } from '../engine/types.ts'
import { type Edge, addCell, addEdge, spacing } from './geometry.ts'
import { biomeColours, ink, riverBlue, shade } from './palette.ts'

export type Terrain = {
  tints: { colour: string; path: Path2D }[]
  coast: Path2D
  rivers: Path2D[]
  relief: Path2D
  lanes: Path2D
  graticule: Path2D
}

// -2..2, lit from the north-west
function hillshade(map: WorldMap, cell: Cell, unit: number): number {
  let slope = 0
  for (const n of cell.neighbours) {
    const other = map.cells[n]
    const dx = other.x - cell.x
    const dy = other.y - cell.y
    const rise = Math.max(0, other.elevation) - cell.elevation
    slope += (rise * (dx + dy)) / (dx * dx + dy * dy)
  }
  return Math.max(-2, Math.min(2, Math.round(slope * unit * 10)))
}

function addRelief(path: Path2D, cell: Cell, s: number) {
  const x = cell.x
  const y = cell.y - s
  if (cell.biome === 'mountains') {
    path.moveTo(x - s, y + s * 0.45)
    path.lineTo(x, y - s * 0.6)
    path.lineTo(x + s, y + s * 0.45)
    path.moveTo(x, y - s * 0.6)
    path.lineTo(x + s * 0.2, y + s * 0.15)
  } else {
    path.moveTo(x - s * 0.8, y + s * 0.3)
    path.quadraticCurveTo(x, y - s * 0.55, x + s * 0.8, y + s * 0.3)
  }
}

export function buildTerrain(map: WorldMap, edges: Edge[]): Terrain {
  const { cells } = map
  const unit = spacing(map)

  const groups = new Map<string, Path2D>()
  const relief = new Path2D()
  for (const cell of cells) {
    if (cell.biome === 'ocean') continue
    const colour = cell.land
      ? shade(biomeColours[cell.biome], 1 + 0.04 * hillshade(map, cell, unit))
      : biomeColours.coast
    let path = groups.get(colour)
    if (!path) groups.set(colour, (path = new Path2D()))
    addCell(path, cell.polygon)
    if (cell.biome === 'mountains' || cell.biome === 'hills') addRelief(relief, cell, unit * 0.2)
  }

  const coast = new Path2D()
  for (const e of edges) if (cells[e.a].land !== cells[e.b].land) addEdge(coast, e)

  const rivers = [new Path2D(), new Path2D(), new Path2D(), new Path2D()]
  for (const id of map.land) {
    const cell = cells[id]
    if (cell.river === 0) continue
    const path = rivers[Math.min(3, Math.ceil(Math.sqrt(cell.river)) - 1)]
    const down = cells[cell.downstream]
    const [ex, ey] = [(cell.x + down.x) / 2, (cell.y + down.y) / 2]
    const feeders = cell.neighbours.filter((n) => cells[n].downstream === id && cells[n].river > 0)
    for (const n of feeders) {
      path.moveTo((cells[n].x + cell.x) / 2, (cells[n].y + cell.y) / 2)
      path.quadraticCurveTo(cell.x, cell.y, ex, ey)
    }
    if (feeders.length === 0) {
      path.moveTo(cell.x, cell.y)
      path.lineTo(ex, ey)
    }
  }

  const lanes = new Path2D()
  for (const id of map.land) {
    for (const n of cells[id].seaLanes) {
      if (n < id) continue
      lanes.moveTo(cells[id].x, cells[id].y)
      lanes.lineTo(cells[n].x, cells[n].y)
    }
  }

  const graticule = new Path2D()
  for (let x = 100; x < map.width; x += 100) {
    graticule.moveTo(x, 0)
    graticule.lineTo(x, map.height)
  }
  for (let y = 100; y < map.height; y += 100) {
    graticule.moveTo(0, y)
    graticule.lineTo(map.width, y)
  }

  const tints = [...groups].map(([colour, path]) => ({ colour, path }))
  return { tints, coast, rivers, relief, lanes, graticule }
}

// px is the size of one device pixel in world units
export function paintTerrain(ctx: CanvasRenderingContext2D, map: WorldMap, terrain: Terrain, px: number) {
  const unit = spacing(map)
  ctx.fillStyle = biomeColours.ocean
  ctx.fillRect(0, 0, map.width, map.height)

  ctx.strokeStyle = ink
  ctx.globalAlpha = 0.07
  ctx.lineWidth = px
  ctx.stroke(terrain.graticule)
  ctx.globalAlpha = 1

  // the stroke hides hairline gaps between neighbouring tints
  ctx.lineWidth = px
  ctx.lineJoin = 'round'
  for (const { colour, path } of terrain.tints) {
    ctx.fillStyle = colour
    ctx.strokeStyle = colour
    ctx.fill(path)
    ctx.stroke(path)
  }

  ctx.lineCap = 'round'
  ctx.strokeStyle = riverBlue
  terrain.rivers.forEach((path, level) => {
    ctx.lineWidth = Math.max(px, unit * 0.022 * (level + 1.5))
    ctx.stroke(path)
  })

  ctx.strokeStyle = ink
  ctx.globalAlpha = 0.4
  ctx.lineWidth = Math.max(px, unit * 0.02)
  ctx.stroke(terrain.relief)

  ctx.globalAlpha = 0.3
  ctx.lineWidth = px * 1.2
  ctx.setLineDash([px * 2, px * 5])
  ctx.stroke(terrain.lanes)
  ctx.setLineDash([])

  ctx.globalAlpha = 0.8
  ctx.lineWidth = px * 1.4
  ctx.stroke(terrain.coast)

  ctx.globalAlpha = 1
  ctx.lineWidth = px * 2
  ctx.strokeRect(0, 0, map.width, map.height)
}
