import { type Frame, emit } from '../frame.ts'
import { techById } from '../techs.ts'
import { techCost } from './research.ts'
import { warsOf } from './war.ts'

function around(f: Frame, start: number, radius: number): number[] {
  const region = [start]
  const depth = new Map([[start, 0]])
  for (let i = 0; i < region.length; i++) {
    const d = depth.get(region[i])!
    if (d >= radius) continue
    for (const n of f.links[region[i]]) {
      if (depth.has(n)) continue
      depth.set(n, d + 1)
      region.push(n)
    }
  }
  return region
}

function owners(f: Frame, region: number[]): number[] {
  const found = new Set<number>()
  for (const id of region) if (f.world.provinces[id].owner >= 0) found.add(f.world.provinces[id].owner)
  return [...found].slice(0, 4)
}

// yearly rolls
export function shocks(f: Frame) {
  const { world, rng } = f
  const { cells, land } = world.map
  const k = world.config.rules.shocks
  if (k <= 0) return
  const spot = (fits: (id: number) => boolean) => {
    for (let i = 0; i < 8; i++) {
      const id = land[rng.int(land.length)]
      if (fits(id)) return id
    }
    return -1
  }

  if (rng.chance(0.03 * k)) {
    const start = spot((id) => world.provinces[id].population > 1000)
    if (start >= 0) {
      const region = around(f, start, 2 + rng.int(4))
      let dead = 0
      for (const id of region) {
        const p = world.provinces[id]
        const lost = Math.round(p.population * rng.range(0.1, 0.35))
        p.population -= lost
        dead += lost
      }
      const text = `Plague spreads from ${cells[start].name} and kills ${dead.toLocaleString('en')}`
      emit(f, 'plague', dead > 100000 ? 3 : 2, owners(f, region), start, text, { dead })
    }
  }

  if (rng.chance(0.04 * k)) {
    const start = land[rng.int(land.length)]
    const region = around(f, start, 2 + rng.int(3))
    for (const id of region) world.provinces[id].harvest = Math.min(world.provinces[id].harvest, 0.45)
    emit(f, 'drought', 1, owners(f, region), start, `Drought withers the fields around ${cells[start].name}`)
  }

  if (rng.chance(0.03 * k)) {
    const id = spot((c) => cells[c].river > 0 && world.provinces[c].owner >= 0)
    if (id >= 0) {
      const p = world.provinces[id]
      p.population = Math.round(p.population * 0.85)
      p.buildings.farms = Math.max(0, p.buildings.farms - 1)
      emit(f, 'flood', 1, [p.owner], id, `The river floods ${cells[id].name}`)
    }
  }

  if (rng.chance(0.02 * k)) {
    const id = spot(
      (c) => (cells[c].biome === 'hills' || cells[c].biome === 'mountains') && world.provinces[c].owner >= 0,
    )
    if (id >= 0) {
      const p = world.provinces[id]
      p.population = Math.round(p.population * 0.9)
      for (const kind of ['farms', 'roads', 'markets', 'forts'] as const)
        p.buildings[kind] = Math.max(0, p.buildings[kind] - 1)
      emit(f, 'earthquake', 1, [p.owner], id, `An earthquake levels ${cells[id].name}`)
    }
  }

  if (rng.chance(0.012 * k)) {
    const id = spot((c) => world.provinces[c].owner >= 0)
    if (id >= 0) {
      const civ = world.civs[world.provinces[id].owner]
      if (civ.government === 'theocracy' || civ.personality.piety > 0.5) {
        civ.legitimacy = Math.min(0.95, civ.legitimacy + 0.2)
        civ.stability = Math.min(1, civ.stability + 0.1)
        emit(
          f,
          'prophet',
          2,
          [civ.id],
          id,
          `A prophet rises in ${cells[id].name} and blesses the rule of ${civ.ruler.name}`,
        )
      } else {
        for (const n of around(f, id, 2)) {
          const p = world.provinces[n]
          if (p.owner === civ.id) p.unrest = Math.min(1, p.unrest + 0.25)
        }
        emit(f, 'prophet', 2, [civ.id], id, `A prophet in ${cells[id].name} preaches against ${civ.ruler.name}`)
      }
    }
  }

  for (const civ of world.civs) {
    if (!civ.alive) continue
    if (
      rng.chance(0.004 * k) &&
      civ.stability > 0.6 &&
      civ.golden <= world.tick &&
      warsOf(world, civ.id).length === 0
    ) {
      civ.golden = world.tick + 80 + rng.int(80)
      emit(f, 'golden_age', 2, [civ.id], civ.capital, `${civ.name} enters a golden age`)
    }
    const tech = techById.get(civ.research.tech)
    if (rng.chance(0.006 * k) && tech) {
      civ.research.progress += 0.4 * techCost(civ, tech)
      emit(f, 'discovery', 1, [civ.id], civ.capital, `Scholars in ${civ.name} make a breakthrough in ${tech.name}`)
    }
  }
}
