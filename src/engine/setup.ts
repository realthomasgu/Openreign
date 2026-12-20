import { type Frame, held, makeFrame } from './frame.ts'
import { census, measure } from './systems/census.ts'
import { learn, noBonus, techs } from './techs.ts'
import type { Rng } from './rng.ts'
import type { Civ, Personality, Province, World } from './types.ts'

const traits = [
  'brave', 'cautious', 'cruel', 'just', 'pious', 'cynical', 'greedy', 'generous',
  'scholarly', 'warlike', 'paranoid', 'charming', 'stubborn', 'frail',
]

// Okabe-Ito first, then Tol's muted set, then spares for successor states
export const civColours = [
  '#0072b2', '#d55e00', '#009e73', '#cc79a7', '#e69f00', '#332288', '#882255', '#56b4e9',
  '#999933', '#44aa99', '#cc6677', '#f0e442', '#7a4a1e', '#aa4499', '#117733', '#555555',
  '#6b8e23', '#b8860b', '#4682b4', '#a0522d', '#708090', '#8b3a62', '#2e8b57', '#c0504d',
]

export function pickTraits(rng: Rng): string[] {
  const first = rng.int(traits.length)
  const second = (first + 1 + rng.int(traits.length - 1)) % traits.length
  return [traits[first], traits[second]]
}

export function personality(rng: Rng): Personality {
  const slider = () => Math.round(rng.next() * 100) / 100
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

export function blankProvince(): Province {
  return {
    population: 0,
    owner: -1,
    occupier: -1,
    culture: -1,
    unrest: 0.1,
    buildings: { farms: 0, roads: 0, markets: 0, forts: 0 },
    siege: 0,
    harvest: 1,
    heldSince: 0,
    remote: 0,
    fallout: 0,
    crater: false,
  }
}

export type Identity = Pick<
  Civ,
  'name' | 'colour' | 'culture' | 'government' | 'ruler' | 'personality' | 'capital' | 'ai'
>

export function foundCiv(world: World, identity: Identity, parent = -1): Civ {
  const civ: Civ = {
    id: world.civs.length,
    ...identity,
    alive: true,
    founded: world.tick,
    fell: -1,
    parent,
    treasury: 0,
    muster: 0,
    works: 0,
    project: null,
    techs: [],
    research: { tech: '', progress: 0 },
    bonus: noBonus(),
    policy: {
      budget: { military: 25, infrastructure: 30, research: 25, reserves: 20 },
      tax: 0.3,
      stances: {},
      goals: [],
      focus: null,
    },
    relations: {},
    reputation: 0,
    stability: 0.6,
    legitimacy: 0.6,
    exhaustion: 0,
    crisis: 0,
    golden: 0,
    colonyAt: 0,
    council: { next: 0, last: -99, alarm: false, asked: false },
    nuclear: { programme: -1, warheads: 0, stock: 0, doctrine: 'retaliate', used: false },
    stats: {
      provinces: 0,
      occupied: 0,
      population: 0,
      army: 0,
      wings: 0,
      revenue: 0,
      military: 0,
      load: 0,
      capacity: 1,
      power: 0,
      arms: 1,
      oil: false,
      uranium: false,
    },
  }
  world.civs.push(civ)
  return civ
}

const claimedShare = [0, 0.12, 0.28, 0.5, 0.75, 1, 1]

// later starts: civs take turns claiming a neighbour until the era's share of land is held
function spread(f: Frame, share: number) {
  const { world } = f
  const fronts = world.civs.map((civ) => [...held(f, civ.id)])
  let claimed = fronts.reduce((sum, front) => sum + front.length, 0)
  const goal = world.map.land.length * share
  let moved = true
  while (claimed < goal && moved) {
    moved = false
    for (const civ of world.civs) {
      const front = fronts[civ.id]
      for (let i = 0; i < front.length; i++) {
        const free = f.links[front[i]].find((n) => world.provinces[n].owner === -1)
        if (free === undefined) continue
        world.provinces[free].owner = civ.id
        front.push(free)
        claimed++
        moved = true
        break
      }
    }
  }
  f.stale = true
}

// fills in the engine's side of a fresh world
export function prepare(world: World) {
  const f = makeFrame(world)
  const era = world.config.rules.startEra
  const cadence = world.config.councilYears * 4
  for (const civ of world.civs) {
    for (const tech of techs) if (tech.era < era) learn(civ, tech.id)
    civ.treasury = 100 * (1 + era) * (1 + era)
    civ.council.next = 4 + ((civ.id * 7) % cadence)
  }
  if (era > 0) {
    spread(f, claimedShare[era])
    for (const id of world.map.land) {
      const p = world.provinces[id]
      if (p.owner < 0) continue
      const civ = world.civs[p.owner]
      const seat = civ.capital === id
      p.buildings.farms = Math.floor(era * 0.6)
      p.buildings.markets = Math.floor(era * 0.4)
      p.buildings.roads = Math.floor(era * 0.5)
      p.buildings.forts = seat ? Math.floor(era * 0.5) : 0
      p.population = Math.round(p.population * (seat ? 1 : 2) * (1 + civ.bonus.food))
    }
  }
  for (const civ of world.civs) measure(f, civ)
  census(f)
}
