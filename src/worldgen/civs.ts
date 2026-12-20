import type { WorldConfig } from '../engine/config.ts'
import { makeLanguage, personName, placeName, realmName } from '../engine/names/language.ts'
import type { Rng } from '../engine/rng.ts'
import type { Cell, Civ, Culture, Government, Personality, Province, WorldMap } from '../engine/types.ts'
import { round } from './num.ts'

// Okabe-Ito first, then Tol's muted set
export const civColours = [
  '#0072b2', '#d55e00', '#009e73', '#cc79a7', '#e69f00', '#332288', '#882255', '#56b4e9',
  '#999933', '#44aa99', '#cc6677', '#f0e442', '#7a4a1e', '#aa4499', '#117733', '#555555',
]

const governments: [Government, number][] = [
  ['tribal', 0.4],
  ['monarchy', 0.35],
  ['theocracy', 0.15],
  ['republic', 0.1],
]

const traits = [
  'brave', 'cautious', 'cruel', 'just', 'pious', 'cynical', 'greedy', 'generous',
  'scholarly', 'warlike', 'paranoid', 'charming', 'stubborn', 'frail',
]

function gap(a: Cell, b: Cell): number {
  return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y))
}

// the cell that keeps the most distance from those picked, weighted
function farthest(pool: Cell[], picked: Cell[], weight: (c: Cell) => number): Cell {
  let best = pool[0]
  let bestScore = -1
  for (const c of pool) {
    let near = Infinity
    for (const p of picked) near = Math.min(near, gap(c, p))
    const score = near * weight(c)
    if (score > bestScore) {
      best = c
      bestScore = score
    }
  }
  return best
}

export function placeCapitals(map: WorldMap, config: WorldConfig, rng: Rng): number[] {
  const { cells } = map
  const landNeighbours = (c: Cell) => c.neighbours.filter((n) => cells[n].land)
  const harsh = ['mountains', 'tundra', 'desert', 'marsh']
  let pool = map.land
    .map((id) => cells[id])
    .filter((c) => !harsh.includes(c.biome) && map.landmasses[c.landmass] >= 10 && landNeighbours(c).length >= 3)
  if (pool.length < config.civs * 2) pool = map.land.map((id) => cells[id])

  const fertility = new Map<number, number>()
  let richest = 0
  for (const c of pool) {
    const around = landNeighbours(c)
    const f = c.yields.food + around.reduce((sum, n) => sum + cells[n].yields.food, 0) / Math.max(1, around.length)
    fertility.set(c.id, f)
    richest = Math.max(richest, f)
  }

  if (config.placement === 'clustered') {
    const focus = rng.pick(pool)
    const keep = Math.max(config.civs * 8, Math.floor(pool.length / 4))
    pool = [...pool].sort((a, b) => gap(a, focus) - gap(b, focus) || a.id - b.id).slice(0, keep)
  }

  const picked: Cell[] = []
  const weight = (c: Cell) => 0.5 + (0.5 * fertility.get(c.id)!) / richest
  while (picked.length < config.civs && picked.length < pool.length) {
    const next =
      picked.length === 0
        ? pool.reduce((a, b) => (fertility.get(b.id)! > fertility.get(a.id)! ? b : a))
        : farthest(pool, picked, weight)
    picked.push(next)
    pool = pool.filter((c) => c !== next)
  }
  return picked.map((c) => c.id)
}

function spreadCultures(map: WorldMap, provinces: Province[], seeds: number[]) {
  const { cells } = map
  let ring = seeds
  seeds.forEach((id, culture) => (provinces[id].culture = culture))
  while (ring.length > 0) {
    const next: number[] = []
    for (const id of ring) {
      for (const n of [...cells[id].neighbours, ...cells[id].seaLanes]) {
        if (!cells[n].land || provinces[n].culture !== -1) continue
        provinces[n].culture = provinces[id].culture
        next.push(n)
      }
    }
    ring = next
  }
}

function personality(rng: Rng): Personality {
  const slider = () => round(rng.next(), 2)
  return {
    aggression: slider(),
    expansionism: slider(),
    honour: slider(),
    greed: slider(),
    piety: slider(),
    xenophobia: slider(),
    risk: slider(),
    patience: slider(),
  }
}

function government(rng: Rng): Government {
  let roll = rng.next()
  for (const [kind, share] of governments) {
    roll -= share
    if (roll < 0) return kind
  }
  return 'tribal'
}

export function settle(map: WorldMap, provinces: Province[], config: WorldConfig, rng: Rng) {
  const { cells } = map
  const capitals = placeCapitals(map, config, rng)

  const seeds = [...capitals]
  const cultureCount = Math.min(24, Math.max(capitals.length + 2, Math.round(map.land.length / 40)))
  const land = map.land.map((id) => cells[id])
  while (seeds.length < cultureCount && seeds.length < land.length) {
    seeds.push(farthest(land, seeds.map((id) => cells[id]), () => 1).id)
  }
  spreadCultures(map, provinces, seeds)

  const taken = new Set<string>()
  const cultures: Culture[] = seeds.map((_, id) => {
    const language = makeLanguage(rng)
    return { id, name: personName(language, rng, taken), language }
  })
  for (const id of map.land) cells[id].name = placeName(cultures[provinces[id].culture].language, rng, taken)

  const civs: Civ[] = capitals.map((capital, id) => {
    const language = cultures[id].language
    const first = rng.int(traits.length)
    const second = (first + 1 + rng.int(traits.length - 1)) % traits.length
    return {
      id,
      name: realmName(language, rng, taken),
      colour: civColours[id % civColours.length],
      culture: id,
      government: government(rng),
      ruler: { name: personName(language, rng, taken), age: 18 + rng.int(30), traits: [traits[first], traits[second]] },
      personality: personality(rng),
      capital,
      ai: 'regent',
    }
  })

  for (const civ of civs) provinces[civ.capital].owner = civ.id
  for (const civ of civs) {
    for (const n of cells[civ.capital].neighbours) {
      if (cells[n].land && provinces[n].owner === -1) provinces[n].owner = civ.id
    }
  }

  for (const id of map.land) {
    const p = provinces[id]
    const settled = p.owner === -1 ? 1 : civs[p.owner].capital === id ? 5 : 2.5
    p.population = Math.round(cells[id].yields.food * 300 * settled * rng.range(0.6, 1.3))
  }
  return { cultures, civs }
}
