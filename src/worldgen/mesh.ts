import { Delaunay } from 'd3-delaunay'
import type { Rng } from '../engine/rng.ts'
import { round } from './num.ts'

export type MeshCell = { x: number; y: number; polygon: number[]; neighbours: number[]; edge: boolean }

function centroid(ring: ArrayLike<ArrayLike<number>>): [number, number] {
  let area = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = [ring[i][0], ring[i][1]]
    const [x1, y1] = [ring[i + 1][0], ring[i + 1][1]]
    const cross = x0 * y1 - x1 * y0
    area += cross
    cx += (x0 + x1) * cross
    cy += (y0 + y1) * cross
  }
  return [cx / (3 * area), cy / (3 * area)]
}

export function buildMesh(rng: Rng, width: number, height: number, count: number): MeshCell[] {
  const cols = Math.max(4, Math.round(Math.sqrt((count * width) / height)))
  const rows = Math.max(4, Math.round(count / cols))
  const n = cols * rows
  const points = new Float64Array(n * 2)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = (r * cols + c) * 2
      points[i] = ((c + 0.5 + rng.range(-0.4, 0.4)) * width) / cols
      points[i + 1] = ((r + 0.5 + rng.range(-0.4, 0.4)) * height) / rows
    }
  }

  const bounds: [number, number, number, number] = [0, 0, width, height]
  for (let pass = 0; pass < 2; pass++) {
    const voronoi = new Delaunay(points).voronoi(bounds)
    for (let i = 0; i < n; i++) {
      const [x, y] = centroid(voronoi.cellPolygon(i))
      points[i * 2] = x
      points[i * 2 + 1] = y
    }
  }
  for (let i = 0; i < points.length; i++) points[i] = round(points[i], 2)

  const voronoi = new Delaunay(points).voronoi(bounds)
  const cells: MeshCell[] = []
  for (let i = 0; i < n; i++) {
    const ring = voronoi.cellPolygon(i)
    const polygon: number[] = []
    let edge = false
    for (let k = 0; k < ring.length - 1; k++) {
      const x = round(ring[k][0], 2)
      const y = round(ring[k][1], 2)
      if (x <= 0 || y <= 0 || x >= width || y >= height) edge = true
      polygon.push(x, y)
    }
    cells.push({
      x: points[i * 2],
      y: points[i * 2 + 1],
      polygon,
      neighbours: [...voronoi.neighbors(i)].sort((a, b) => a - b),
      edge,
    })
  }
  return cells
}
