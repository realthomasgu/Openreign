import { balance } from '../config.ts'
import { type Frame, emit, held } from '../frame.ts'
import { personName, realmName } from '../names/language.ts'
import { civColours, foundCiv, personality, pickTraits } from '../setup.ts'
import { learn } from '../techs.ts'
import type { Army, Civ, Government } from '../types.ts'
import { measure } from './census.ts'
import { shift, sign } from './diplomacy.ts'
import { take } from './territory.ts'
import { declare } from './war.ts'

function successor(f: Frame, parent: Civ, seat: number, lands: number[]): Civ | null {
  const { world } = f
  const alive = world.civs.filter((c) => c.alive)
  if (alive.length >= balance.maxCivs) return null
  const culture = world.provinces[seat].culture
  const language = world.cultures[culture].language
  const used = new Set(alive.map((c) => c.colour))
  const forms: Government[] =
    parent.government === 'tribal' ? ['tribal'] : ['monarchy', 'monarchy', 'republic', 'theocracy']
  const civ = foundCiv(
    world,
    {
      name: realmName(language, f.rng, new Set(world.civs.map((c) => c.name))),
      colour: civColours.find((c) => !used.has(c)) ?? civColours[world.civs.length % civColours.length],
      culture,
      government: f.rng.pick(forms),
      ruler: {
        name: personName(language, f.rng, new Set()),
        age: 25 + f.rng.int(25),
        traits: pickTraits(f.rng),
        since: world.tick,
      },
      personality: personality(f.rng),
      capital: seat,
      ai: parent.ai,
    },
    parent.id,
  )
  for (const id of parent.techs) learn(civ, id)
  civ.treasury = 60 + 10 * lands.length
  civ.council.next = world.tick + 4
  for (const id of lands) {
    take(f, id, civ.id)
    world.provinces[id].unrest *= 0.5
  }
  // armies standing on the new state's land go over to it
  for (const army of world.armies) {
    if ((army.owner === parent.id || army.against === parent.id) && lands.includes(army.province)) {
      army.owner = civ.id
      army.against = -1
      army.path = []
    }
  }
  measure(f, civ)
  shift(world, civ.id, parent.id, -40, -20)
  shift(world, parent.id, civ.id, -40, -20)
  return civ
}

// the rebels have taken their province
export function uprising(f: Frame, rebels: Army) {
  const { world } = f
  const seat = rebels.province
  const home = world.provinces[seat]
  const parent = world.civs[home.owner]
  const foreign = home.culture !== parent.culture

  // nearby provinces of the same mind go with it
  const region = [seat]
  for (let i = 0; i < region.length && region.length < 12; i++) {
    for (const n of f.links[region[i]]) {
      const p = world.provinces[n]
      if (p.owner !== parent.id || n === parent.capital || region.includes(n)) continue
      if ((foreign && p.culture === home.culture) || p.unrest > 0.4) region.push(n)
    }
  }
  const civ = successor(f, parent, seat, region)
  if (!civ) {
    take(f, seat, -1)
    rebels.strength = 0
    emit(f, 'revolt', 1, [parent.id], seat, `${world.map.cells[seat].name} slips from ${parent.name}'s grip`)
    return
  }
  rebels.owner = civ.id
  rebels.against = -1
  rebels.morale = 0.8
  parent.legitimacy = Math.max(0, parent.legitimacy - 0.1)
  sign(f, 'peace', parent.id, civ.id)
  emit(
    f,
    'secession',
    region.length >= 4 ? 3 : 2,
    [civ.id, parent.id],
    seat,
    `${civ.name} breaks away from ${parent.name}`,
    {
      provinces: region.length,
    },
  )
}

// splits a civ's land around seats far from the capital. The first group stays with the civ.
function partition(f: Frame, civ: Civ, pieces: number): number[][] {
  const { world } = f
  const { cells } = world.map
  const land = held(f, civ.id)
  const gap = (a: number, b: number) => {
    const [dx, dy] = [cells[a].x - cells[b].x, cells[a].y - cells[b].y]
    return dx * dx + dy * dy
  }
  const seats = [civ.capital]
  while (seats.length < pieces) {
    let best = -1
    let bestGap = -1
    for (const id of land) {
      if (seats.includes(id)) continue
      const d = Math.min(...seats.map((s) => gap(id, s))) * (0.5 + world.provinces[id].population / 20000)
      if (d > bestGap) {
        best = id
        bestGap = d
      }
    }
    if (best < 0) break
    seats.push(best)
  }
  const groups: number[][] = seats.map((s) => [s])
  for (const id of land) {
    if (seats.includes(id)) continue
    let nearest = 0
    for (let i = 1; i < seats.length; i++) if (gap(id, seats[i]) < gap(id, seats[nearest])) nearest = i
    groups[nearest].push(id)
  }
  return groups
}

// a realm that stays ungovernable breaks into successor states
export function shatter(f: Frame, civ: Civ) {
  const pieces = Math.min(5, Math.max(3, Math.round(civ.stats.provinces / 10)))
  const groups = partition(f, civ, pieces)
  const heirs: Civ[] = []
  for (const group of groups.slice(1)) {
    const heir = successor(f, civ, group[0], group)
    if (heir) heirs.push(heir)
  }
  if (heirs.length === 0) return
  for (const heir of heirs) {
    sign(f, 'peace', civ.id, heir.id)
    for (const other of heirs) if (other.id < heir.id) sign(f, 'peace', other.id, heir.id)
  }
  if (civ.government === 'empire') civ.government = 'monarchy'
  civ.stability = 0.5
  civ.legitimacy = 0.5
  civ.exhaustion *= 0.5
  civ.crisis = 0
  const names = heirs.map((h) => h.name).join(', ')
  emit(
    f,
    'collapse',
    3,
    [civ.id, ...heirs.map((h) => h.id)],
    civ.capital,
    `${civ.name} collapses. ${names} rise from it`,
    {
      states: heirs.length,
    },
  )
}

// a rival claimant takes the far half and fights for the rest
export function civilWar(f: Frame, civ: Civ) {
  const groups = partition(f, civ, 2)
  if (groups.length < 2 || groups[1].length < 2) return
  const rival = successor(f, civ, groups[1][0], groups[1])
  if (!rival) return
  rival.government = civ.government
  civ.stability = Math.max(civ.stability, 0.4)
  emit(
    f,
    'civil_war',
    3,
    [civ.id, rival.id],
    rival.capital,
    `${civ.name} splits. ${rival.ruler.name} founds ${rival.name}`,
  )
  declare(f, rival.id, civ.id, 'succession')
}

export function collapse(f: Frame) {
  for (const civ of f.world.civs) {
    if (!civ.alive) continue
    if (civ.stability < 0.15) civ.crisis++
    else if (civ.crisis > 0) civ.crisis--
    if (civ.crisis >= balance.crisisTicks && civ.stats.provinces >= 6) shatter(f, civ)
  }
}
