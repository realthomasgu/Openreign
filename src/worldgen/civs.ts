import type { WorldConfig } from '../engine/config.ts'
import { makeLanguage, personName, placeName, realmName } from '../engine/names/language.ts'
import type { Rng } from '../engine/rng.ts'
import { civColours, foundCiv, personality, pickTraits } from '../engine/setup.ts'
import type { Cell, Culture, Government, Province, World, WorldMap } from '../engine/types.ts'

const governments: [Government, number][] = [
  ['tribal', 0.4],
  ['monarchy', 0.35],
  ['theocracy', 0.15],
  ['republic', 0.1],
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

function government(rng: Rng): Government {
  let roll = rng.next()
  for (const [kind, share] of governments) {
    roll -= share
    if (roll < 0) return kind
  }
  return 'tribal'
}

export function settle(world: World, rng: Rng) {
  const { map, provinces, config } = world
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
  world.cultures = cultures
  for (const id of map.land) cells[id].name = placeName(cultures[provinces[id].culture].language, rng, taken)

  capitals.forEach((capital, id) => {
    const language = cultures[id].language
    // roll everything first, so a fixed realm leaves the dice of the others alone
    const name = realmName(language, rng, taken)
    const form = government(rng)
    const ruler = { name: personName(language, rng, taken), age: 18 + rng.int(30), traits: pickTraits(rng), since: 0 }
    const mind = personality(rng)
    const setup = config.realms[id] ?? {}
    foundCiv(world, {
      name: setup.name?.trim() || name,
      colour: setup.colour ?? civColours[id % civColours.length],
      culture: id,
      government: setup.government ?? form,
      ruler,
      personality: setup.personality ?? mind,
      capital,
      ai: 'regent',
    })
  })
  const { civs } = world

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
}
