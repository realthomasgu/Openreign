import type { Cell, WorldMap } from '../engine/types.ts'

type Lane = { a: number; b: number; d2: number }

function gap(a: Cell, b: Cell): number {
  return (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)
}

// coastal cells on other landmasses within a few sea hops
function crossings(map: WorldMap, from: Cell, hops: number): number[] {
  const { cells } = map
  const seen = new Set<number>()
  const found = new Set<number>()
  let ring = from.neighbours.filter((n) => !cells[n].land)
  for (const n of ring) seen.add(n)
  for (let h = 0; h < hops && ring.length > 0; h++) {
    const next: number[] = []
    for (const id of ring) {
      for (const n of cells[id].neighbours) {
        if (cells[n].land) {
          if (cells[n].landmass !== from.landmass) found.add(n)
        } else if (!seen.has(n)) {
          seen.add(n)
          next.push(n)
        }
      }
    }
    ring = next
  }
  return [...found]
}

export function linkSeaLanes(map: WorldMap) {
  const { cells } = map
  const coast = map.land.filter((id) => cells[id].coastal)
  const reach = map.width * 0.085
  const byLength = (p: Lane, q: Lane) => p.d2 - q.d2 || p.a - q.a || p.b - q.b

  const straits: Lane[] = []
  for (const a of coast) {
    for (const b of crossings(map, cells[a], 4)) {
      const d2 = gap(cells[a], cells[b])
      if (a < b && d2 <= reach * reach) straits.push({ a, b, d2 })
    }
  }
  straits.sort(byLength)

  const group = map.landmasses.map((_, i) => i)
  const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i])))
  const link = (a: number, b: number) => {
    cells[a].seaLanes.push(b)
    cells[b].seaLanes.push(a)
    group[find(cells[a].landmass)] = find(cells[b].landmass)
  }
  // one crossing per stretch of coast
  const crowded = (a: number, b: number) =>
    [a, ...cells[a].neighbours].some((n) => cells[n].seaLanes.some((t) => cells[t].landmass === cells[b].landmass))
  for (const { a, b } of straits) if (!crowded(a, b) && !crowded(b, a)) link(a, b)

  // join what is left with the shortest crossings, so no landmass stays cut off
  const shortest = new Map<number, Lane>()
  for (const a of coast) {
    for (const b of coast) {
      const la = cells[a].landmass
      const lb = cells[b].landmass
      if (la >= lb) continue
      const key = la * map.landmasses.length + lb
      const d2 = gap(cells[a], cells[b])
      const held = shortest.get(key)
      if (!held || d2 < held.d2) shortest.set(key, { a, b, d2 })
    }
  }
  for (const { a, b } of [...shortest.values()].sort(byLength)) {
    if (find(cells[a].landmass) !== find(cells[b].landmass)) link(a, b)
  }
  for (const id of coast) cells[id].seaLanes.sort((p, q) => p - q)
}
