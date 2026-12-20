import type { WorldMap } from '../engine/types.ts'

// the border two neighbouring cells share
export type Edge = { a: number; b: number; x1: number; y1: number; x2: number; y2: number }

export function addCell(path: Path2D, polygon: number[]) {
  path.moveTo(polygon[0], polygon[1])
  for (let i = 2; i < polygon.length; i += 2) path.lineTo(polygon[i], polygon[i + 1])
  path.closePath()
}

export function addEdge(path: Path2D, e: Edge) {
  path.moveTo(e.x1, e.y1)
  path.lineTo(e.x2, e.y2)
}

export function findEdges(map: WorldMap): Edge[] {
  const open = new Map<string, number>()
  const edges: Edge[] = []
  for (const cell of map.cells) {
    const p = cell.polygon
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length
      const [x1, y1, x2, y2] = [p[i], p[i + 1], p[j], p[j + 1]]
      const forward = x1 < x2 || (x1 === x2 && y1 < y2)
      const key = forward ? `${x1},${y1},${x2},${y2}` : `${x2},${y2},${x1},${y1}`
      const other = open.get(key)
      if (other === undefined) open.set(key, cell.id)
      else edges.push({ a: other, b: cell.id, x1, y1, x2, y2 })
    }
  }
  return edges
}

export function spacing(map: WorldMap): number {
  return Math.sqrt((map.width * map.height) / map.cells.length)
}
