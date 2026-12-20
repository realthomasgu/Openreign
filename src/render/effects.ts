import { ink } from './palette.ts'

type Point = { x: number; y: number }

export type Effect =
  { kind: 'battle'; at: Point; start: number } | { kind: 'strike'; from: Point; at: Point; start: number }

const battleMs = 900
const flightMs = 700
const strikeMs = 3200

function battle(ctx: CanvasRenderingContext2D, at: Point, t: number, px: number) {
  const r = (4 + 9 * t) * px
  ctx.globalAlpha = 1 - t
  ctx.strokeStyle = ink
  ctx.lineWidth = 1.6 * px
  ctx.beginPath()
  ctx.arc(at.x, at.y, r, 0, Math.PI * 2)
  ctx.moveTo(at.x - 3.5 * px, at.y - 3.5 * px)
  ctx.lineTo(at.x + 3.5 * px, at.y + 3.5 * px)
  ctx.moveTo(at.x + 3.5 * px, at.y - 3.5 * px)
  ctx.lineTo(at.x - 3.5 * px, at.y + 3.5 * px)
  ctx.stroke()
}

function strike(ctx: CanvasRenderingContext2D, e: { from: Point; at: Point }, age: number, px: number, unit: number) {
  const { from, at } = e
  const lift = Math.hypot(at.x - from.x, at.y - from.y) * 0.3
  const bend = { x: (from.x + at.x) / 2, y: (from.y + at.y) / 2 - lift }
  const flown = Math.min(1, age / flightMs)
  ctx.strokeStyle = ink
  ctx.lineWidth = 1.5 * px
  ctx.globalAlpha = age < flightMs ? 0.9 : Math.max(0, 0.9 - (age - flightMs) / 600)
  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  for (let i = 1; i <= 24; i++) {
    const t = (flown * i) / 24
    const k = 1 - t
    ctx.lineTo(k * k * from.x + 2 * k * t * bend.x + t * t * at.x, k * k * from.y + 2 * k * t * bend.y + t * t * at.y)
  }
  ctx.stroke()
  if (age < flightMs) return

  const t = (age - flightMs) / (strikeMs - flightMs)
  const flash = Math.max(0, 1 - t * 5)
  if (flash > 0) {
    ctx.globalAlpha = flash
    ctx.fillStyle = '#fffdf2'
    ctx.beginPath()
    ctx.arc(at.x, at.y, unit * (0.6 + 6 * t), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 0.5 * (1 - t)
  ctx.fillStyle = '#b4401f'
  ctx.beginPath()
  ctx.arc(at.x, at.y, unit * 0.55, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 0.9 * (1 - t)
  ctx.strokeStyle = '#7a2b22'
  ctx.lineWidth = Math.max(1.5 * px, unit * 0.12 * (1 - t))
  ctx.beginPath()
  ctx.arc(at.x, at.y, unit * (0.5 + 2.6 * Math.sqrt(t)), 0, Math.PI * 2)
  ctx.stroke()
}

// Paints what still runs and drops what has finished. px is one CSS pixel in world units.
export function paintEffects(ctx: CanvasRenderingContext2D, effects: Effect[], now: number, px: number, unit: number) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i]
    const age = now - e.start
    if (age >= (e.kind === 'battle' ? battleMs : strikeMs)) effects.splice(i, 1)
    else if (age < 0) continue
    else if (e.kind === 'battle') battle(ctx, e.at, age / battleMs, px)
    else strike(ctx, e, age, px, unit)
  }
  ctx.globalAlpha = 1
}
