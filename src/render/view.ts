import type { Event, World } from '../engine/types.ts'
import { type Camera, clampCamera, fitZoom, zoomAt } from './camera.ts'
import { type Effect, paintEffects } from './effects.ts'
import { addCell, findEdges, spacing } from './geometry.ts'
import { buildRealmLabels, paintLabels } from './labels.ts'
import { type MapMode, fighting, isShaded, ramps, shades, standing, standings } from './modes.ts'
import { ink, paper } from './palette.ts'
import {
  type Political,
  type Wash,
  buildPolitical,
  buildWashes,
  paintBorders,
  paintRealms,
  paintWashes,
} from './political.ts'
import { buildTerrain, paintTerrain } from './terrain.ts'
import { type Motion, marchMs, paintUnits } from './units.ts'

export type Look = { mode: MapMode; civ: number; province: number }

export type MapView = {
  update(next: World, events: Event[]): void
  look(next: Look): void
  flyToCell(id: number, visit?: boolean): void
  flyToCiv(id: number): void
  destroy(): void
}

// hover passes -1 when the pointer leaves the land
// calm skips fades and glides
type Handlers = { pick(cell: number): void; hover(cell: number, x: number, y: number): void; calm?(): boolean }

const fadeMs = 500
const flyMs = 650
const visitMs = 2800

export function createMapView(host: HTMLElement, start: World, on: Handlers): MapView {
  const { map } = start
  const { cells } = map
  const unit = spacing(map)
  const edges = findEdges(map)
  const terrain = buildTerrain(map, edges)

  let world = start
  let look: Look = { mode: 'political', civ: -1, province: -1 }
  let political = buildPolitical(world, edges)
  let tints: (string | null)[] = []
  let washes: Wash[] | null = null
  let old: { political: Political; tints: (string | null)[]; start: number } | null = null
  let realmLabels = buildRealmLabels(world)
  let labelsStale = false
  let labelled = 0
  let hovered = -1
  const motion: Motion = new Map()
  const effects: Effect[] = []

  // terrain drawn once, reused until the reader zooms past its resolution
  const rasterScale = Math.min(3, 4096 / map.width)
  const raster = document.createElement('canvas')
  raster.width = Math.round(map.width * rasterScale)
  raster.height = Math.round(map.height * rasterScale)
  const rasterCtx = raster.getContext('2d')!
  rasterCtx.scale(rasterScale, rasterScale)
  paintTerrain(rasterCtx, map, terrain, 1 / rasterScale)

  const layers = ['terrain', 'political', 'units', 'labels'].map(() => {
    const canvas = document.createElement('canvas')
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'
    host.append(canvas)
    return canvas.getContext('2d')!
  })
  const [terrainCtx, politicalCtx, unitCtx, labelCtx] = layers

  const camera: Camera = { x: map.width / 2, y: map.height / 2, zoom: 1 }
  const view = { width: 0, height: 0 }
  let dpr = 1
  let frame = 0
  let lastFrame = 0
  const pointers = new Map<number, { x: number; y: number }>()
  const drift = { x: 0, y: 0 }
  let flight: { from: Camera; to: Camera; start: number } | null = null
  // where the camera returns after a visit
  let home: { camera: Camera; at: number } | null = null

  function restyle() {
    const { mode, civ } = look
    washes = isShaded(mode) ? buildWashes(world, shades(world, mode), ramps[mode]) : null
    if (mode === 'diplomacy' && world.civs[civ]?.alive) {
      tints = world.civs.map((c) => standings[standing(world, civ, c.id)].colour)
    } else if (mode === 'war') {
      tints = world.civs.map((c) => (fighting(world, c.id) ? c.colour : null))
    } else {
      tints = world.civs.map((c) => (mode === 'terrain' ? null : c.colour))
    }
  }

  function outline(ctx: CanvasRenderingContext2D, id: number, width: number, alpha: number) {
    const path = new Path2D()
    addCell(path, cells[id].polygon)
    ctx.globalAlpha = alpha
    ctx.lineWidth = width
    ctx.strokeStyle = ink
    ctx.stroke(path)
    ctx.globalAlpha = 1
  }

  function draw(now: number) {
    const scale = camera.zoom * dpr
    const px = 1 / camera.zoom
    const ox = (view.width / 2 - camera.x * camera.zoom) * dpr
    const oy = (view.height / 2 - camera.y * camera.zoom) * dpr
    for (const ctx of layers) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    }
    terrainCtx.fillStyle = paper
    terrainCtx.fillRect(0, 0, terrainCtx.canvas.width, terrainCtx.canvas.height)
    for (const ctx of layers) ctx.setTransform(scale, 0, 0, scale, ox, oy)

    if (scale <= rasterScale) terrainCtx.drawImage(raster, 0, 0, map.width, map.height)
    else paintTerrain(terrainCtx, map, terrain, 1 / scale)

    if (old && now - old.start >= fadeMs) old = null
    if (washes) {
      paintWashes(politicalCtx, washes)
    } else {
      const fade = old ? Math.max(0, (now - old.start) / fadeMs) : 1
      if (old) paintRealms(politicalCtx, old.political, old.tints, scale, 1 - fade)
      paintRealms(politicalCtx, political, tints, scale, fade)
    }
    paintBorders(politicalCtx, political, scale, look.mode === 'terrain' ? 0.5 : 1)
    const chosen = political.realms[look.civ]
    if (chosen) {
      politicalCtx.strokeStyle = ink
      politicalCtx.lineWidth = 2.4 * px
      politicalCtx.stroke(chosen.rim)
    }

    paintUnits(unitCtx, world, camera.zoom, now, motion)
    paintEffects(unitCtx, effects, now, px, unit)

    if (labelsStale && now - labelled > 400) {
      realmLabels = buildRealmLabels(world)
      labelsStale = false
      labelled = now
    }
    paintLabels(labelCtx, world, realmLabels, camera, view)
    if (hovered >= 0) outline(labelCtx, hovered, 1.2 * px, 0.55)
    if (look.province >= 0) outline(labelCtx, look.province, 2.2 * px, 1)
  }

  function tick(now: number) {
    frame = 0
    const dt = Math.min(50, now - lastFrame)
    lastFrame = now
    let busy = false
    if (flight) {
      const t = Math.min(1, (now - flight.start) / flyMs)
      const ease = t * t * (3 - 2 * t)
      const { from, to } = flight
      camera.x = from.x + (to.x - from.x) * ease
      camera.y = from.y + (to.y - from.y) * ease
      camera.zoom = from.zoom * Math.pow(to.zoom / from.zoom, ease)
      if (t >= 1) flight = null
      busy = true
    } else if (home && now >= home.at) {
      flight = { from: { ...camera }, to: home.camera, start: now }
      home = null
      busy = true
    } else if (pointers.size === 0 && Math.abs(drift.x) + Math.abs(drift.y) > 0.02) {
      camera.x -= (drift.x * dt) / camera.zoom
      camera.y -= (drift.y * dt) / camera.zoom
      const decay = Math.exp(-dt / 220)
      drift.x *= decay
      drift.y *= decay
      busy = true
    }
    for (const [id, m] of motion) if (now - m.start > marchMs) motion.delete(id)
    clampCamera(camera, map, view)
    draw(now)
    if (busy || home || old || labelsStale || motion.size > 0 || effects.length > 0) invalidate()
  }

  function invalidate() {
    if (frame === 0) frame = requestAnimationFrame(tick)
  }

  // frames a box of world units
  function fly(x: number, y: number, width: number, height: number, visit: boolean) {
    const fit = fitZoom(map, view)
    const wanted = Math.min(view.width / width, view.height / height)
    const to = { x, y, zoom: Math.max(fit, Math.min(fit * 14, wanted)) }
    clampCamera(to, map, view)
    if (!visit) home = null
    else if (!home) home = { camera: { ...camera }, at: 0 }
    if (home) home.at = performance.now() + visitMs
    flight = { from: { ...camera }, to, start: performance.now() }
    drift.x = drift.y = 0
    invalidate()
  }

  function flyToCell(id: number, visit = false) {
    fly(cells[id].x, cells[id].y, unit * 14, unit * 10, visit)
  }

  function flyToCiv(id: number) {
    let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const cell of map.land) {
      if (world.provinces[cell].owner !== id) continue
      x1 = Math.min(x1, cells[cell].x)
      y1 = Math.min(y1, cells[cell].y)
      x2 = Math.max(x2, cells[cell].x)
      y2 = Math.max(y2, cells[cell].y)
    }
    if (x1 > x2) return
    fly((x1 + x2) / 2, (y1 + y2) / 2, (x2 - x1) * 1.5 + unit * 8, (y2 - y1) * 1.5 + unit * 8, false)
  }

  function launchSite(next: World, from: number, target: number) {
    const civ = next.civs[from]
    let site = cells[civ.capital]
    if (civ.bonus.rocketry) return site
    let best = Infinity
    for (const wing of next.wings) {
      if (wing.owner !== from) continue
      const base = cells[wing.base]
      const d = Math.hypot(base.x - cells[target].x, base.y - cells[target].y)
      if (d < best) [best, site] = [d, base]
    }
    return site
  }

  function update(next: World, events: Event[]) {
    const now = performance.now()
    const calm = on.calm?.() ?? false
    let redrawn = next.civs.length !== world.civs.length
    for (const id of map.land) {
      if (redrawn) break
      const [a, b] = [world.provinces[id], next.provinces[id]]
      redrawn = a.owner !== b.owner || a.occupier !== b.occupier
    }
    const before = new Map(world.armies.map((a) => [a.id, a.province]))
    for (const army of next.armies) {
      const from = before.get(army.id)
      if (!calm && from !== undefined && from !== army.province) motion.set(army.id, { from, start: now })
    }
    for (const e of events) {
      if (effects.length >= 40) break
      if (e.type === 'battle') effects.push({ kind: 'battle', at: cells[e.province], start: now })
      if (e.type === 'nuclear_strike') {
        effects.push({
          kind: 'strike',
          from: launchSite(next, e.actors[0], e.province),
          at: cells[e.province],
          start: now,
        })
      }
    }
    world = next
    if (redrawn) {
      old = calm ? null : { political, tints, start: now }
      political = buildPolitical(world, edges)
      labelsStale = true
    }
    restyle()
    invalidate()
  }

  function zoomBy(sx: number, sy: number, factor: number) {
    const fit = fitZoom(map, view)
    const target = Math.max(fit * 0.8, Math.min(fit * 14, camera.zoom * factor))
    zoomAt(camera, view, sx, sy, target / camera.zoom)
    invalidate()
  }

  function local(e: MouseEvent) {
    const box = host.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }

  // the nearest centre owns the point, since the cells are Voronoi
  function cellAt(at: { x: number; y: number }): number {
    const x = camera.x + (at.x - view.width / 2) / camera.zoom
    const y = camera.y + (at.y - view.height / 2) / camera.zoom
    if (x < 0 || y < 0 || x > map.width || y > map.height) return -1
    let best = -1
    let bestD = Infinity
    for (const cell of cells) {
      const d = (cell.x - x) * (cell.x - x) + (cell.y - y) * (cell.y - y)
      if (d < bestD) [bestD, best] = [d, cell.id]
    }
    return cells[best].land ? best : -1
  }

  function hover(cell: number, at: { x: number; y: number }) {
    if (cell !== hovered) invalidate()
    hovered = cell
    on.hover(cell, at.x, at.y)
  }

  let lastMove = 0
  let press: { x: number; y: number } | null = null
  function onDown(e: PointerEvent) {
    host.setPointerCapture(e.pointerId)
    const at = local(e)
    pointers.set(e.pointerId, at)
    press = pointers.size === 1 ? at : null
    drift.x = drift.y = 0
    flight = home = null
    lastMove = e.timeStamp
    host.style.cursor = 'grabbing'
    hover(-1, at)
  }

  function onMove(e: PointerEvent) {
    const before = pointers.get(e.pointerId)
    const at = local(e)
    if (!before) {
      if (e.pointerType === 'mouse') hover(cellAt(at), at)
      return
    }
    pointers.set(e.pointerId, at)
    const share = pointers.size
    camera.x -= (at.x - before.x) / share / camera.zoom
    camera.y -= (at.y - before.y) / share / camera.zoom
    if (share === 2) {
      const other = [...pointers].find(([id]) => id !== e.pointerId)![1]
      const was = Math.hypot(before.x - other.x, before.y - other.y)
      const now = Math.hypot(at.x - other.x, at.y - other.y)
      if (was > 0) zoomBy((at.x + other.x) / 2, (at.y + other.y) / 2, now / was)
    } else {
      const dt = Math.max(1, e.timeStamp - lastMove)
      drift.x = drift.x * 0.6 + ((at.x - before.x) / dt) * 0.4
      drift.y = drift.y * 0.6 + ((at.y - before.y) / dt) * 0.4
    }
    lastMove = e.timeStamp
    invalidate()
  }

  function onUp(e: PointerEvent) {
    const at = local(e)
    pointers.delete(e.pointerId)
    if (pointers.size > 0) return
    host.style.cursor = 'grab'
    if (press && Math.hypot(at.x - press.x, at.y - press.y) < 5 && e.type === 'pointerup') {
      drift.x = drift.y = 0
      on.pick(cellAt(at))
    }
    press = null
    if (e.timeStamp - lastMove > 80) drift.x = drift.y = 0
    lastFrame = performance.now()
    invalidate()
  }

  function onLeave(e: PointerEvent) {
    if (pointers.size === 0) hover(-1, local(e))
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault()
    flight = home = null
    const at = local(e)
    zoomBy(at.x, at.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)))
  }

  function onDoubleClick(e: MouseEvent) {
    const at = local(e)
    zoomBy(at.x, at.y, 1.8)
  }

  const resize = new ResizeObserver(() => {
    const first = view.width === 0
    view.width = host.clientWidth
    view.height = host.clientHeight
    dpr = window.devicePixelRatio || 1
    for (const ctx of layers) {
      ctx.canvas.width = Math.round(view.width * dpr)
      ctx.canvas.height = Math.round(view.height * dpr)
    }
    if (first) camera.zoom = fitZoom(map, view)
    invalidate()
  })
  resize.observe(host)
  restyle()

  host.style.cursor = 'grab'
  host.addEventListener('pointerdown', onDown)
  host.addEventListener('pointermove', onMove)
  host.addEventListener('pointerup', onUp)
  host.addEventListener('pointercancel', onUp)
  host.addEventListener('pointerleave', onLeave)
  host.addEventListener('wheel', onWheel, { passive: false })
  host.addEventListener('dblclick', onDoubleClick)

  function destroy() {
    cancelAnimationFrame(frame)
    resize.disconnect()
    host.removeEventListener('pointerdown', onDown)
    host.removeEventListener('pointermove', onMove)
    host.removeEventListener('pointerup', onUp)
    host.removeEventListener('pointercancel', onUp)
    host.removeEventListener('pointerleave', onLeave)
    host.removeEventListener('wheel', onWheel)
    host.removeEventListener('dblclick', onDoubleClick)
    for (const ctx of layers) ctx.canvas.remove()
  }

  return {
    update,
    look(next) {
      look = next
      restyle()
      invalidate()
    },
    flyToCell,
    flyToCiv,
    destroy,
  }
}
