import type { Cell, World } from '../engine/types.ts'
import type { Camera } from './camera.ts'
import { spacing } from './geometry.ts'
import { ink, paper } from './palette.ts'

const serif = "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif"
const tracking = 0.3

type Point = { x: number; y: number }

// text set along a quadratic curve, size in world units
export type RealmLabel = { text: string; from: Point; bend: Point; to: Point; size: number }

function mainland(world: World, civ: number): Cell[] {
  const { cells } = world.map
  const seen = new Set<number>()
  let best: Cell[] = []
  for (const id of world.map.land) {
    if (world.provinces[id].owner !== civ || seen.has(id)) continue
    const part: Cell[] = []
    const stack = [id]
    seen.add(id)
    while (stack.length > 0) {
      const at = cells[stack.pop()!]
      part.push(at)
      for (const n of at.neighbours) {
        if (world.provinces[n].owner === civ && !seen.has(n)) {
          seen.add(n)
          stack.push(n)
        }
      }
    }
    if (part.length > best.length) best = part
  }
  return best
}

function realmLabel(world: World, civ: number, unit: number): RealmLabel | null {
  const part = mainland(world, civ)
  if (part.length === 0) return null
  const cx = part.reduce((s, c) => s + c.x, 0) / part.length
  const cy = part.reduce((s, c) => s + c.y, 0) / part.length
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (const c of part) {
    sxx += (c.x - cx) * (c.x - cx)
    syy += (c.y - cy) * (c.y - cy)
    sxy += (c.x - cx) * (c.y - cy)
  }
  // long axis of the territory, kept shallow enough to read
  let angle = 0.5 * Math.atan2(2 * sxy, sxx - syy)
  if (angle > Math.PI / 2) angle -= Math.PI
  if (angle < -Math.PI / 2) angle += Math.PI
  // a round territory has no real axis, so its name stays level
  const spread = sxx + syy
  const stretch = spread > 0 ? Math.sqrt((sxx - syy) * (sxx - syy) + 4 * sxy * sxy) / spread : 0
  angle = Math.max(-0.6, Math.min(0.6, angle)) * Math.min(1, stretch * 1.4)
  const [ux, uy] = [Math.cos(angle), Math.sin(angle)]

  const along = part.map((c) => (c.x - cx) * ux + (c.y - cy) * uy)
  const across = part.map((c) => (c.y - cy) * ux - (c.x - cx) * uy)
  const lo = Math.min(...along)
  const hi = Math.max(...along)
  const length = hi - lo + unit
  const depth = Math.max(...across) - Math.min(...across) + unit

  const drift = [0, 1, 2].map((third) => {
    const inside = across.filter((_, i) => {
      const t = (along[i] - lo) / (hi - lo || 1)
      return Math.min(2, Math.floor(t * 3)) === third
    })
    return inside.length > 0 ? (0.7 * inside.reduce((s, v) => s + v, 0)) / inside.length : 0
  })
  const span = length * 0.38
  const text = world.civs[civ].name.toUpperCase()
  const fit = Math.min((span * 2) / (text.length * (0.7 + tracking)), depth * 0.42)
  const size = Math.max(unit * 0.3, Math.min(unit * 2.4, fit))

  // step aside so the name clears the capital
  const capital = world.map.cells[world.civs[civ].capital]
  const offset = (capital.y - cy) * ux - (capital.x - cx) * uy - drift[1]
  const room = size * 1.5 - Math.abs(offset)
  const aside = room > 0 ? (offset >= 0 ? -room : room) : 0
  const at = (t: number, off: number): Point => ({
    x: cx + ux * t - uy * (off + aside),
    y: cy + uy * t + ux * (off + aside),
  })
  const from = at(-span, drift[0])
  const to = at(span, drift[2])
  const mid = at(0, drift[1])
  const bend = { x: 2 * mid.x - (from.x + to.x) / 2, y: 2 * mid.y - (from.y + to.y) / 2 }
  return { text, from, bend, to, size }
}

export function buildRealmLabels(world: World): RealmLabel[] {
  const unit = spacing(world.map)
  return world.civs.flatMap((civ) => (civ.alive ? (realmLabel(world, civ.id, unit) ?? []) : []))
}

function curvePoint(label: RealmLabel, t: number): Point {
  const k = 1 - t
  return {
    x: k * k * label.from.x + 2 * k * t * label.bend.x + t * t * label.to.x,
    y: k * k * label.from.y + 2 * k * t * label.bend.y + t * t * label.to.y,
  }
}

function paintRealmLabel(ctx: CanvasRenderingContext2D, label: RealmLabel, zoom: number) {
  // small realms keep a readable name, large ones fade as the reader zooms in
  const size = Math.max(label.size, 10 / zoom)
  const onScreen = size * zoom
  if (onScreen > 150) return
  ctx.globalAlpha = 0.72 * Math.min(1, (150 - onScreen) / 60)
  ctx.font = `${size}px ${serif}`

  const steps = 24
  const points = Array.from({ length: steps + 1 }, (_, i) => curvePoint(label, i / steps))
  const run = [0]
  for (let i = 1; i <= steps; i++) {
    run.push(run[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y))
  }
  const widths = [...label.text].map((ch) => ctx.measureText(ch).width)
  const total = widths.reduce((s, w) => s + w, 0) + tracking * size * (widths.length - 1)
  let cursor = (run[steps] - total) / 2

  ;[...label.text].forEach((ch, i) => {
    // a name longer than its curve runs on past the ends
    const target = cursor + widths[i] / 2
    let seg = 1
    while (seg < steps && run[seg] < target) seg++
    const t = (target - run[seg - 1]) / (run[seg] - run[seg - 1] || 1)
    const [a, b] = [points[seg - 1], points[seg]]
    ctx.save()
    ctx.translate(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
    ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x))
    ctx.strokeText(ch, 0, 0)
    ctx.fillText(ch, 0, 0)
    ctx.restore()
    cursor += widths[i] + tracking * size
  })
}

// Runs under the camera transform. zoom is CSS pixels per world unit.
export function paintLabels(
  ctx: CanvasRenderingContext2D,
  world: World,
  realmLabels: RealmLabel[],
  camera: Camera,
  view: { width: number; height: number },
) {
  const { cells } = world.map
  const zoom = camera.zoom
  const px = 1 / zoom
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.fillStyle = ink
  ctx.strokeStyle = paper

  if (zoom > 3) {
    const halfW = view.width / 2 / zoom
    const halfH = view.height / 2 / zoom
    const capitals = new Set(world.civs.filter((c) => c.alive).map((c) => c.capital))
    ctx.globalAlpha = Math.min(0.7, (zoom - 3) * 0.7)
    ctx.font = `italic ${11 * px}px ${serif}`
    ctx.lineWidth = 2.5 * px
    const unit = spacing(world.map)
    for (const id of world.map.land) {
      const cell = cells[id]
      if (capitals.has(id) || Math.abs(cell.x - camera.x) > halfW || Math.abs(cell.y - camera.y) > halfH) continue
      const relief = cell.biome === 'mountains' || cell.biome === 'hills'
      const y = cell.y + (relief ? unit * 0.12 : 0)
      ctx.strokeText(cell.name, cell.x, y)
      ctx.fillText(cell.name, cell.x, y)
    }
  }

  for (const civ of world.civs) {
    if (!civ.alive) continue
    const cell = cells[civ.capital]
    const r = 2.6 * px
    ctx.globalAlpha = 1
    ctx.lineWidth = 1.5 * px
    ctx.fillRect(cell.x - r, cell.y - r, r * 2, r * 2)
    ctx.strokeRect(cell.x - r, cell.y - r, r * 2, r * 2)
    if (zoom < 1.5) continue
    ctx.font = `${12 * px}px ${serif}`
    ctx.lineWidth = 3 * px
    ctx.strokeText(cell.name, cell.x, cell.y + 11 * px)
    ctx.fillText(cell.name, cell.x, cell.y + 11 * px)
  }

  ctx.lineWidth = 2.5 * px
  for (const label of realmLabels) paintRealmLabel(ctx, label, zoom)
  ctx.globalAlpha = 1
}
