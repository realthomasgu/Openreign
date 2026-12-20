// x and y are the world point at the centre of the view. zoom is CSS pixels per world unit.
export type Camera = { x: number; y: number; zoom: number }

type Size = { width: number; height: number }

export function fitZoom(world: Size, view: Size): number {
  return Math.min(view.width / world.width, view.height / world.height) * 0.96
}

export function clampCamera(camera: Camera, world: Size, view: Size) {
  const fit = fitZoom(world, view)
  camera.zoom = Math.max(fit * 0.8, Math.min(fit * 14, camera.zoom))
  const halfW = view.width / 2 / camera.zoom
  const halfH = view.height / 2 / camera.zoom
  camera.x = halfW * 2 >= world.width ? world.width / 2 : Math.max(halfW, Math.min(world.width - halfW, camera.x))
  camera.y = halfH * 2 >= world.height ? world.height / 2 : Math.max(halfH, Math.min(world.height - halfH, camera.y))
}

// zoom while the world point under (sx, sy) stays put
export function zoomAt(camera: Camera, view: Size, sx: number, sy: number, factor: number) {
  const wx = camera.x + (sx - view.width / 2) / camera.zoom
  const wy = camera.y + (sy - view.height / 2) / camera.zoom
  camera.zoom *= factor
  camera.x = wx - (sx - view.width / 2) / camera.zoom
  camera.y = wy - (sy - view.height / 2) / camera.zoom
}
