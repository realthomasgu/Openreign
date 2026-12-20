import { makeRng, type Rng } from './rng.ts'
import type { Event, EventType, World, WorldMap } from './types.ts'

// Scratch for one tick. Nothing here outlives the step.
export type Frame = {
  world: World
  rng: Rng
  events: Event[]
  councils: number[]
  links: number[][]
  held: number[][]
  near: number[][]
  foes: Set<number>
  friends: Set<number>
  stale: boolean
  wealth: number[]
  materials: number[]
  levels: number[]
  science: number[]
  support: Map<number, number>
}

const linkCache = new WeakMap<WorldMap, number[][]>()

// land neighbours plus sea lanes
export function landLinks(map: WorldMap): number[][] {
  let links = linkCache.get(map)
  if (!links) {
    const { cells } = map
    links = cells.map((c) => (c.land ? [...c.neighbours.filter((n) => cells[n].land), ...c.seaLanes] : []))
    linkCache.set(map, links)
  }
  return links
}

export function makeFrame(world: World): Frame {
  return {
    world,
    rng: makeRng(world.rng),
    events: [],
    councils: [],
    links: landLinks(world.map),
    held: [],
    near: [],
    foes: new Set(),
    friends: new Set(),
    stale: true,
    wealth: [],
    materials: [],
    levels: [],
    science: [],
    support: new Map(),
  }
}

const pair = (a: number, b: number) => a * 4096 + b

function reindex(f: Frame) {
  const { world } = f
  const held: number[][] = world.civs.map(() => [])
  const near = world.civs.map(() => new Set<number>())
  // civs count as neighbours across up to four provinces of unclaimed land
  const reach = new Map<number, number>()
  const edge: number[] = []
  for (const id of world.map.land) {
    const owner = world.provinces[id].owner
    if (owner < 0) continue
    held[owner].push(id)
    reach.set(id, owner)
    edge.push(id)
  }
  let ring = edge
  for (let depth = 0; depth < 3; depth++) {
    const next: number[] = []
    for (const id of ring) {
      const owner = reach.get(id)!
      for (const n of f.links[id]) {
        const other = reach.get(n)
        if (other === undefined) {
          if (depth === 2) continue
          reach.set(n, owner)
          next.push(n)
        } else if (other !== owner) {
          near[owner].add(other)
          near[other].add(owner)
        }
      }
    }
    ring = next
  }
  f.held = held
  f.near = near.map((set) => [...set].sort((a, b) => a - b))

  f.foes = new Set()
  f.friends = new Set()
  const befriend = (a: number, b: number) => {
    f.friends.add(pair(a, b))
    f.friends.add(pair(b, a))
  }
  for (const war of world.wars) {
    for (const a of war.attackers) {
      for (const d of war.defenders) {
        f.foes.add(pair(a, d))
        f.foes.add(pair(d, a))
      }
    }
    for (const side of [war.attackers, war.defenders]) {
      for (const a of side) for (const b of side) if (a !== b) befriend(a, b)
    }
  }
  for (const t of world.treaties) {
    if (t.type === 'alliance' || t.type === 'vassalage' || t.type === 'coalition') befriend(t.parties[0], t.parties[1])
  }
  f.stale = false
}

export function held(f: Frame, civ: number): number[] {
  if (f.stale) reindex(f)
  return f.held[civ] ?? []
}

export function near(f: Frame, civ: number): number[] {
  if (f.stale) reindex(f)
  return f.near[civ] ?? []
}

export function hostile(f: Frame, a: number, b: number): boolean {
  if (f.stale) reindex(f)
  return f.foes.has(pair(a, b))
}

export function friendly(f: Frame, a: number, b: number): boolean {
  if (a === b) return true
  if (f.stale) reindex(f)
  return f.friends.has(pair(a, b)) && !f.foes.has(pair(a, b))
}

export function atWar(f: Frame, civ: number): boolean {
  return f.world.wars.some((w) => w.attackers.includes(civ) || w.defenders.includes(civ))
}

export function yearOf(world: World, tick = world.tick): number {
  return world.config.rules.startYear + Math.floor(tick / 4)
}

export function emit(
  f: Frame,
  type: EventType,
  weight: number,
  actors: number[],
  province: number,
  text: string,
  data?: Event['data'],
) {
  const event: Event = { tick: f.world.tick, type, weight, actors, province, text }
  if (data) event.data = data
  f.events.push(event)
}

export function clamp(value: number, lo: number, hi: number): number {
  return value < lo ? lo : value > hi ? hi : value
}

let seen = new Int32Array(0)
let from = new Int32Array(0)
let depth = new Int32Array(0)
let stamp = 0

// breadth-first over land links. Returns the steps after `start` up to the first cell that meets `goal`.
export function route(
  f: Frame,
  start: number,
  pass: (id: number) => boolean,
  goal: (id: number) => boolean,
  reach: number,
): number[] | null {
  const size = f.world.map.cells.length
  if (seen.length < size) {
    seen = new Int32Array(size)
    from = new Int32Array(size)
    depth = new Int32Array(size)
  }
  stamp++
  const queue = [start]
  seen[start] = stamp
  depth[start] = 0
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head]
    if (at !== start && goal(at)) {
      const steps: number[] = []
      for (let c = at; c !== start; c = from[c]) steps.push(c)
      return steps.reverse()
    }
    if (depth[at] >= reach) continue
    for (const n of f.links[at]) {
      if (seen[n] === stamp || !pass(n)) continue
      seen[n] = stamp
      from[n] = at
      depth[n] = depth[at] + 1
      queue.push(n)
    }
  }
  return null
}

// hop counts from the sources, -1 where out of reach
export function hops(f: Frame, sources: number[], pass: (id: number) => boolean, reach = 999): Int16Array {
  const out = new Int16Array(f.world.map.cells.length).fill(-1)
  const queue = [...sources]
  for (const s of sources) out[s] = 0
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head]
    if (out[at] >= reach) continue
    for (const n of f.links[at]) {
      if (out[n] !== -1 || !pass(n)) continue
      out[n] = out[at] + 1
      queue.push(n)
    }
  }
  return out
}
