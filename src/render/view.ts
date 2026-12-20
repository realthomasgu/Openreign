import type { World } from '../engine/types.ts'
import { type Camera, clampCamera, fitZoom, zoomAt } from './camera.ts'
import { findEdges } from './geometry.ts'
import { buildRealmLabels, paintLabels } from './labels.ts'
import { paper } from './palette.ts'
import { buildPolitical, paintPolitical } from './political.ts'
import { buildTerrain, paintTerrain } from './terrain.ts'

export function createMapView(host: HTMLElement, world: World) {
  const { map } = world
  const edges = findEdges(map)
  const terrain = buildTerrain(map, edges)
  const political = buildPolitical(world, edges)
  const realmLabels = buildRealmLabels(world)

  // terrain drawn once, reused until the reader zooms past its resolution
  const rasterScale = Math.min(3, 4096 / map.width)
  const raster = document.createElement('canvas')
  raster.width = Math.round(map.width * rasterScale)
  raster.height = Math.round(map.height * rasterScale)
  const rasterCtx = raster.getContext('2d')!
  rasterCtx.scale(rasterScale, rasterScale)
  paintTerrain(rasterCtx, map, terrain, 1 / rasterScale)

  const layers = ['terrain', 'political', 'labels'].map(() => {
    const canvas = document.createElement('canvas')
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'
    host.append(canvas)
    return canvas.getContext('2d')!
  })
  const [terrainCtx, politicalCtx, labelCtx] = layers

  const camera: Camera = { x: map.width / 2, y: map.height / 2, zoom: 1 }
  const view = { width: 0, height: 0 }
  let dpr = 1
  let frame = 0
  let lastFrame = 0
  const pointers = new Map<number, { x: number; y: number }>()
  const drift = { x: 0, y: 0 }

  function draw() {
    const scale = camera.zoom * dpr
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
    paintPolitical(politicalCtx, political, scale)
    paintLabels(labelCtx, world, realmLabels, camera, view)
  }

  function tick(now: number) {
    frame = 0
    const dt = Math.min(50, now - lastFrame)
    lastFrame = now
    if (pointers.size === 0 && Math.abs(drift.x) + Math.abs(drift.y) > 0.02) {
      camera.x -= (drift.x * dt) / camera.zoom
      camera.y -= (drift.y * dt) / camera.zoom
      const decay = Math.exp(-dt / 220)
      drift.x *= decay
      drift.y *= decay
      invalidate()
    }
    clampCamera(camera, map, view)
    draw()
  }

  function invalidate() {
    if (frame === 0) frame = requestAnimationFrame(tick)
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

  let lastMove = 0
  function onDown(e: PointerEvent) {
    host.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, local(e))
    drift.x = drift.y = 0
    lastMove = e.timeStamp
    host.style.cursor = 'grabbing'
  }

  function onMove(e: PointerEvent) {
    const before = pointers.get(e.pointerId)
    if (!before) return
    const at = local(e)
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
    pointers.delete(e.pointerId)
    if (pointers.size > 0) return
    host.style.cursor = 'grab'
    if (e.timeStamp - lastMove > 80) drift.x = drift.y = 0
    lastFrame = performance.now()
    invalidate()
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault()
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

  host.style.cursor = 'grab'
  host.addEventListener('pointerdown', onDown)
  host.addEventListener('pointermove', onMove)
  host.addEventListener('pointerup', onUp)
  host.addEventListener('pointercancel', onUp)
  host.addEventListener('wheel', onWheel, { passive: false })
  host.addEventListener('dblclick', onDoubleClick)

  return () => {
    cancelAnimationFrame(frame)
    resize.disconnect()
    host.removeEventListener('pointerdown', onDown)
    host.removeEventListener('pointermove', onMove)
    host.removeEventListener('pointerup', onUp)
    host.removeEventListener('pointercancel', onUp)
    host.removeEventListener('wheel', onWheel)
    host.removeEventListener('dblclick', onDoubleClick)
    for (const ctx of layers) ctx.canvas.remove()
  }
}
