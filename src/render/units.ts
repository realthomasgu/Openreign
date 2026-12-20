import type { Army, World } from '../engine/types.ts'
import { spacing } from './geometry.ts'
import { ink, paper } from './palette.ts'

// the cell an army just left, and when it left
export type Motion = Map<number, { from: number; start: number }>

export const marchMs = 220
const rebel = '#5a1f1a'
const alarm = '#a8322a'

function arrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, head: number) {
  const angle = Math.atan2(y2 - y1, x2 - x1)
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.moveTo(x2 - head * Math.cos(angle - 0.5), y2 - head * Math.sin(angle - 0.5))
  ctx.lineTo(x2, y2)
  ctx.lineTo(x2 - head * Math.cos(angle + 0.5), y2 - head * Math.sin(angle + 0.5))
  ctx.stroke()
}

function crater(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    ctx.moveTo(x + Math.cos(a) * r * 1.4, y + Math.sin(a) * r * 1.4)
    ctx.lineTo(x + Math.cos(a) * r * 2.1, y + Math.sin(a) * r * 2.1)
  }
  ctx.stroke()
}

// Runs under the camera transform. zoom is CSS pixels per world unit.
export function paintUnits(ctx: CanvasRenderingContext2D, world: World, zoom: number, now: number, motion: Motion) {
  const { cells } = world.map
  const unit = spacing(world.map)
  // markers hold their size on screen, and shrink a little on a far view
  const px = Math.min(1, 0.5 + zoom * 0.4) / zoom
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  for (const id of world.map.land) {
    const p = world.provinces[id]
    const cell = cells[id]
    if (p.siege > 0) {
      ctx.strokeStyle = alarm
      ctx.lineWidth = 1.6 * px
      ctx.setLineDash([3 * px, 3 * px])
      ctx.beginPath()
      ctx.arc(cell.x, cell.y, unit * 0.4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.15, p.siege))
      ctx.stroke()
      ctx.setLineDash([])
    }
    if (p.crater) {
      ctx.fillStyle = ink
      ctx.strokeStyle = ink
      ctx.lineWidth = px
      crater(ctx, cell.x, cell.y + unit * 0.22, 2.2 * px)
    }
  }

  const bases = new Map<number, number>()
  ctx.strokeStyle = ink
  ctx.lineWidth = 1.1 * px
  ctx.setLineDash([4 * px, 3 * px])
  ctx.globalAlpha = 0.6
  for (const wing of world.wings) {
    bases.set(wing.base, wing.owner)
    if (wing.mission < 0) continue
    const [a, b] = [cells[wing.base], cells[wing.mission]]
    const lift = Math.hypot(b.x - a.x, b.y - a.y) * 0.22
    ctx.beginPath()
    ctx.moveTo(a.x, a.y - unit * 0.25)
    ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - lift, b.x, b.y)
    ctx.stroke()
  }
  ctx.setLineDash([])
  ctx.globalAlpha = 1
  for (const [base, owner] of bases) {
    const cell = cells[base]
    const s = 4 * px
    const y = cell.y - unit * 0.25
    ctx.fillStyle = world.civs[owner].colour
    ctx.lineWidth = px
    ctx.beginPath()
    ctx.moveTo(cell.x, y - s)
    ctx.lineTo(cell.x + s, y + s * 0.7)
    ctx.lineTo(cell.x, y + s * 0.25)
    ctx.lineTo(cell.x - s, y + s * 0.7)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }

  const camps = new Map<number, Army[]>()
  for (const army of world.armies) {
    const camp = camps.get(army.province)
    if (camp) camp.push(army)
    else camps.set(army.province, [army])
  }
  for (const [id, camp] of camps) {
    const cell = cells[id]
    camp.forEach((army, i) => {
      const r = (2.2 + 1.4 * Math.max(0, Math.log10(army.strength) - 1.5)) * px
      let x = cell.x + (i - (camp.length - 1) / 2) * r * 1.7
      let y = cell.y
      const moved = motion.get(army.id)
      if (moved) {
        const t = Math.max(0, Math.min(1, (now - moved.start) / marchMs))
        x += (cells[moved.from].x - cell.x) * (1 - t)
        y += (cells[moved.from].y - cell.y) * (1 - t)
      }
      const next = army.path.length > 0 ? cells[army.path[0]] : null
      if (next && zoom > 0.9) {
        const d = Math.hypot(next.x - x, next.y - y)
        const reach = Math.min(0.55, (r + 7 * px) / d)
        ctx.strokeStyle = ink
        ctx.globalAlpha = 0.55
        ctx.lineWidth = px
        arrow(ctx, x, y, x + (next.x - x) * reach, y + (next.y - y) * reach, 2.5 * px)
        ctx.globalAlpha = 1
      }
      ctx.fillStyle = army.owner < 0 ? rebel : world.civs[army.owner].colour
      ctx.strokeStyle = army.owner < 0 ? paper : ink
      ctx.lineWidth = px
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    })
  }
}
