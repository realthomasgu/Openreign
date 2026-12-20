import type { World } from '../engine/types.ts'
import { type Edge, addCell, addEdge } from './geometry.ts'
import { ink } from './palette.ts'

export type Political = {
  realms: { colour: string; area: Path2D; rim: Path2D }[]
  borders: Path2D
  provinceLines: Path2D
}

export function buildPolitical(world: World, edges: Edge[]): Political {
  const { cells } = world.map
  const owner = (id: number) => world.provinces[id].owner
  const realms = world.civs.map((civ) => ({ colour: civ.colour, area: new Path2D(), rim: new Path2D() }))
  for (const id of world.map.land) {
    if (owner(id) !== -1) addCell(realms[owner(id)].area, cells[id].polygon)
  }

  const borders = new Path2D()
  const provinceLines = new Path2D()
  for (const e of edges) {
    const [a, b] = [owner(e.a), owner(e.b)]
    if (a !== b) {
      if (a !== -1) addEdge(realms[a].rim, e)
      if (b !== -1) addEdge(realms[b].rim, e)
      if (cells[e.a].land && cells[e.b].land) addEdge(borders, e)
    } else if (cells[e.a].land && cells[e.b].land) {
      addEdge(provinceLines, e)
    }
  }
  return { realms, borders, provinceLines }
}

// zoom is in device pixels per world unit
export function paintPolitical(ctx: CanvasRenderingContext2D, political: Political, zoom: number) {
  const px = 1 / zoom
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const realm of political.realms) {
    ctx.fillStyle = realm.colour
    ctx.globalAlpha = 0.4
    ctx.fill(realm.area)
    // a darker band along the inside of the frontier, the way atlases tint borders
    ctx.save()
    ctx.clip(realm.area)
    ctx.strokeStyle = realm.colour
    ctx.globalAlpha = 0.6
    ctx.lineWidth = px * 7
    ctx.stroke(realm.rim)
    ctx.restore()
  }

  ctx.strokeStyle = ink
  if (zoom > 3.2) {
    ctx.globalAlpha = Math.min(0.22, (zoom - 3.2) * 0.1)
    ctx.lineWidth = px
    ctx.stroke(political.provinceLines)
  }
  ctx.globalAlpha = 0.75
  ctx.lineWidth = px * 1.3
  ctx.stroke(political.borders)
  ctx.globalAlpha = 1
}
