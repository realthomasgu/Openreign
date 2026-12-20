import type { World } from '../engine/types.ts'
import { type Edge, addCell, addEdge } from './geometry.ts'
import { ink } from './palette.ts'

export type Political = {
  realms: { area: Path2D; rim: Path2D }[]
  // land held by force, one path per occupier
  occupied: Map<number, Path2D>
  borders: Path2D
  provinceLines: Path2D
}

export type Wash = { colour: string; path: Path2D }

export function buildPolitical(world: World, edges: Edge[]): Political {
  const { cells } = world.map
  const owner = (id: number) => world.provinces[id].owner
  const realms = world.civs.map(() => ({ area: new Path2D(), rim: new Path2D() }))
  const occupied = new Map<number, Path2D>()
  for (const id of world.map.land) {
    if (owner(id) === -1) continue
    addCell(realms[owner(id)].area, cells[id].polygon)
    const occupier = world.provinces[id].occupier
    if (occupier < 0) continue
    let path = occupied.get(occupier)
    if (!path) occupied.set(occupier, (path = new Path2D()))
    addCell(path, cells[id].polygon)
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
  return { realms, occupied, borders, provinceLines }
}

// one path per ramp step
export function buildWashes(world: World, bins: Int8Array, ramp: string[]): Wash[] {
  const washes = ramp.map((colour) => ({ colour, path: new Path2D() }))
  for (const id of world.map.land) {
    if (bins[id] >= 0) addCell(washes[bins[id]].path, world.map.cells[id].polygon)
  }
  return washes
}

const hatches = new Map<string, CanvasPattern>()

function hatch(ctx: CanvasRenderingContext2D, colour: string, zoom: number): CanvasPattern {
  let pattern = hatches.get(colour)
  if (!pattern) {
    const tile = document.createElement('canvas')
    tile.width = tile.height = 12
    const t = tile.getContext('2d')!
    t.strokeStyle = colour
    t.lineWidth = 3.5
    t.lineCap = 'square'
    for (const shift of [-12, 0, 12]) {
      t.beginPath()
      t.moveTo(shift, 12)
      t.lineTo(shift + 12, 0)
      t.stroke()
    }
    pattern = ctx.createPattern(tile, 'repeat')!
    hatches.set(colour, pattern)
  }
  pattern.setTransform(new DOMMatrix([1 / zoom, 0, 0, 1 / zoom, 0, 0]))
  return pattern
}

// zoom is in device pixels per world unit. tints[civ] null leaves a realm bare.
export function paintRealms(
  ctx: CanvasRenderingContext2D,
  political: Political,
  tints: (string | null)[],
  zoom: number,
  alpha: number,
) {
  const px = 1 / zoom
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  political.realms.forEach((realm, civ) => {
    const colour = tints[civ]
    if (!colour) return
    ctx.fillStyle = colour
    ctx.globalAlpha = 0.4 * alpha
    ctx.fill(realm.area)
    // a darker band along the inside of the frontier, the way atlases tint borders
    ctx.save()
    ctx.clip(realm.area)
    ctx.strokeStyle = colour
    ctx.globalAlpha = 0.6 * alpha
    ctx.lineWidth = px * 7
    ctx.stroke(realm.rim)
    ctx.restore()
  })
  for (const [civ, path] of political.occupied) {
    const colour = tints[civ]
    if (!colour) continue
    ctx.fillStyle = hatch(ctx, colour, zoom)
    ctx.globalAlpha = 0.75 * alpha
    ctx.fill(path)
  }
  ctx.globalAlpha = 1
}

export function paintWashes(ctx: CanvasRenderingContext2D, washes: Wash[]) {
  ctx.globalAlpha = 0.82
  for (const wash of washes) {
    ctx.fillStyle = wash.colour
    ctx.fill(wash.path)
  }
  ctx.globalAlpha = 1
}

export function paintBorders(ctx: CanvasRenderingContext2D, political: Political, zoom: number, alpha: number) {
  const px = 1 / zoom
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = ink
  if (zoom > 3.2) {
    ctx.globalAlpha = Math.min(0.22, (zoom - 3.2) * 0.1) * alpha
    ctx.lineWidth = px
    ctx.stroke(political.provinceLines)
  }
  ctx.globalAlpha = 0.75 * alpha
  ctx.lineWidth = px * 1.3
  ctx.stroke(political.borders)
  ctx.globalAlpha = 1
}
