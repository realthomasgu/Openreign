import { createNoise2D } from 'simplex-noise'
import type { WorldConfig } from '../engine/config.ts'
import type { Rng } from '../engine/rng.ts'
import type { WorldMap } from '../engine/types.ts'
import type { MeshCell } from './mesh.ts'
import { clamp, fbm, round } from './num.ts'

// hops to the nearest sea cell, 0 for sea
export function seaDistance(map: WorldMap): number[] {
  const dist: number[] = map.cells.map((c) => (c.land ? -1 : 0))
  let ring = map.cells.filter((c) => !c.land).map((c) => c.id)
  for (let d = 1; ring.length > 0; d++) {
    const next: number[] = []
    for (const id of ring) {
      for (const n of map.cells[id].neighbours) {
        if (dist[n] === -1) {
          dist[n] = d
          next.push(n)
        }
      }
    }
    ring = next
  }
  return dist
}

export function raiseLand(map: WorldMap, mesh: MeshCell[], config: WorldConfig, rng: Rng) {
  const { width, height, cells } = map
  const base = createNoise2D(rng.next)
  const warp = createNoise2D(rng.next)
  const ridge = createNoise2D(rng.next)

  const reach = Math.sqrt((config.landRatio * width * height) / (config.continents * Math.PI)) * 1.35
  const centres: { x: number; y: number; r: number }[] = []
  for (let i = 0; i < config.continents; i++) {
    let best = { x: 0, y: 0 }
    let bestGap = -1
    for (let k = 0; k < 24; k++) {
      const x = rng.range(0.14, 0.86) * width
      const y = rng.range(0.18, 0.82) * height
      let gap = Infinity
      for (const c of centres) gap = Math.min(gap, (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y))
      if (gap > bestGap) {
        best = { x, y }
        bestGap = gap
      }
    }
    centres.push({ ...best, r: reach * rng.range(0.75, 1.25) })
  }

  const f = 3 / width
  const raw = cells.map((cell, i) => {
    if (mesh[i].edge) return -9
    const wx = cell.x + warp(cell.x * f, cell.y * f) * width * 0.08
    const wy = cell.y + warp(cell.x * f + 71.3, cell.y * f + 19.7) * width * 0.08
    let near = Infinity
    let second = Infinity
    for (const c of centres) {
      const q = Math.sqrt((c.x - wx) * (c.x - wx) + (c.y - wy) * (c.y - wy)) / c.r
      if (q < near) [near, second] = [q, near]
      else if (q < second) second = q
    }
    // sink a channel where two continents meet
    const channel = Math.max(0, 1 - (second - near) / 0.3)
    const mask = Math.max(-1, 1 - near * near) - channel * channel * 1.2
    const margin = Math.min(cell.x, width - cell.x, cell.y, height - cell.y) / (width * 0.07)
    const shelf = margin < 1 ? (1 - margin) * (1 - margin) * 2 : 0
    return mask + 0.45 * fbm(base, cell.x * f, cell.y * f) - shelf
  })

  const sorted = [...raw].sort((a, b) => a - b)
  const sea = sorted[Math.floor((1 - config.landRatio) * sorted.length)]
  const top = sorted[sorted.length - 1]
  const floor = sorted.find((v) => v > -9) ?? sea
  for (const cell of cells) cell.land = raw[cell.id] > sea

  const dist = seaDistance(map)
  const fr = 2.2 / width
  for (const cell of cells) {
    const e = raw[cell.id]
    if (!cell.land) {
      cell.elevation = round(clamp((e - sea) / (sea - floor), -1, 0), 3)
      continue
    }
    const crest = 1 - Math.abs(ridge(cell.x * fr, cell.y * fr))
    const inland = 0.35 + 0.65 * Math.min(1, dist[cell.id] / 3)
    const h = (0.35 * ((e - sea) / (top - sea)) + 0.65 * crest * crest) * inland
    cell.elevation = round(clamp(h, 0.001, 1), 3)
    cell.coastal = dist[cell.id] === 1
  }

  for (const cell of cells) {
    if (!cell.land || cell.landmass !== -1) continue
    const id = map.landmasses.length
    const stack = [cell.id]
    cell.landmass = id
    let size = 0
    while (stack.length > 0) {
      const at = cells[stack.pop()!]
      size++
      for (const n of at.neighbours) {
        if (cells[n].land && cells[n].landmass === -1) {
          cells[n].landmass = id
          stack.push(n)
        }
      }
    }
    map.landmasses.push(size)
  }
  map.land = cells.filter((c) => c.land).map((c) => c.id)
}
