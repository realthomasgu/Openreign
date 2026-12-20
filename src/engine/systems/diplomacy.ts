import { type Frame, clamp, emit, hostile, near, route } from '../frame.ts'
import type { Civ, Relation, Treaty, TreatyType, World } from '../types.ts'

export function relation(civ: Civ, other: number): Relation {
  return (civ.relations[other] ??= { opinion: 0, trust: 30 })
}

// changes how `a` sees `b`
export function shift(world: World, a: number, b: number, opinion: number, trust = 0) {
  const r = relation(world.civs[a], b)
  r.opinion = clamp(r.opinion + opinion, -100, 100)
  r.trust = clamp(r.trust + trust, 0, 100)
}

export function treatyOf(world: World, a: number, b: number, type: TreatyType): Treaty | undefined {
  return world.treaties.find((t) => t.type === type && t.parties.includes(a) && t.parties.includes(b))
}

export function overlordOf(world: World, civ: number): number {
  return world.treaties.find((t) => t.type === 'vassalage' && t.parties[1] === civ)?.parties[0] ?? -1
}

export const treatyNames: Record<TreatyType, string> = {
  trade: 'trade pact',
  non_aggression: 'non-aggression pact',
  alliance: 'defensive alliance',
  coalition: 'coalition',
  vassalage: 'vassalage',
  tribute: 'tribute',
  arms_limit: 'arms treaty',
  peace: 'truce',
}

// years in force, 0 for no end date
const terms: Record<TreatyType, number> = {
  trade: 0,
  non_aggression: 15,
  alliance: 30,
  coalition: 15,
  vassalage: 0,
  tribute: 10,
  arms_limit: 20,
  peace: 10,
}

const warmth: Record<TreatyType, number> = {
  trade: 8,
  non_aggression: 10,
  alliance: 20,
  coalition: 12,
  vassalage: 0,
  tribute: -10,
  arms_limit: 8,
  peace: 5,
}

export function sign(f: Frame, type: TreatyType, a: number, b: number, against = -1): Treaty {
  const { world } = f
  world.treaties = world.treaties.filter((t) => !(t.type === type && t.parties.includes(a) && t.parties.includes(b)))
  let span = 0
  if (type === 'trade') {
    const way = route(
      f,
      world.civs[a].capital,
      () => true,
      (id) => id === world.civs[b].capital,
      60,
    )
    span = way ? way.length : 40
  }
  const treaty: Treaty = {
    id: world.nextId++,
    type,
    parties: [a, b],
    start: world.tick,
    end: terms[type] ? world.tick + terms[type] * 4 : -1,
    against,
    span,
  }
  world.treaties.push(treaty)
  shift(world, a, b, warmth[type], 3)
  shift(world, b, a, warmth[type], 3)
  f.stale = true
  return treaty
}

export function scrap(f: Frame, treaty: Treaty) {
  f.world.treaties = f.world.treaties.filter((t) => t !== treaty)
  f.stale = true
}

// `civ` walks away from a treaty. Breaking a pledge of peace or defence marks it as faithless.
export function breach(f: Frame, civ: number, treaty: Treaty) {
  const { world } = f
  const other = treaty.parties[0] === civ ? treaty.parties[1] : treaty.parties[0]
  const released = treaty.type === 'vassalage' && treaty.parties[0] === civ
  const grave = !released && ['alliance', 'non_aggression', 'peace', 'vassalage', 'coalition'].includes(treaty.type)
  scrap(f, treaty)
  const me = world.civs[civ]
  me.reputation = clamp(me.reputation - (grave ? 20 : 5), -100, 100)
  shift(world, other, civ, grave ? -40 : -12, grave ? -50 : -10)
  if (grave) {
    for (const c of world.civs) if (c.alive && c.id !== civ && c.id !== other) shift(world, c.id, civ, -4, -6)
  }
  world.civs[other].council.alarm = true
  emit(
    f,
    'betrayal',
    grave ? 3 : 1,
    [civ, other],
    -1,
    `${me.name} breaks its ${treatyNames[treaty.type]} with ${world.civs[other].name}`,
    { treaty: treaty.type },
  )
}

const stanceLean = { ally: 15, friendly: 8, neutral: 0, rival: -15, enemy: -30 }

// yearly: treaties lapse, opinions settle toward what the pair's ties justify
export function upkeep(f: Frame) {
  const { world } = f
  const tick = world.tick
  for (const t of world.treaties) {
    if (t.end < 0 || tick < t.end) continue
    scrap(f, t)
    const [a, b] = t.parties
    emit(
      f,
      'treaty',
      0,
      [a, b],
      -1,
      `The ${treatyNames[t.type]} between ${world.civs[a].name} and ${world.civs[b].name} lapses`,
    )
  }
  world.proposals = world.proposals.filter((p) => tick - p.tick < 12)

  const alive = world.civs.filter((c) => c.alive)
  const total = alive.reduce((sum, c) => sum + c.stats.power, 0) || 1
  const ties = new Map<number, number>()
  const tie = (a: number, b: number, value: number) => {
    ties.set(a * 4096 + b, (ties.get(a * 4096 + b) ?? 0) + value)
    ties.set(b * 4096 + a, (ties.get(b * 4096 + a) ?? 0) + value)
  }
  for (const t of world.treaties) tie(t.parties[0], t.parties[1], warmth[t.type] * 1.5)

  for (const a of alive) {
    a.reputation += a.reputation < 0 ? Math.min(1, -a.reputation) : -Math.min(1, a.reputation)
    const borders = near(f, a.id)
    for (const b of alive) {
      if (a === b) continue
      const bordering = borders.includes(b.id)
      if (!bordering && !a.relations[b.id]) continue
      const r = relation(a, b.id)
      const bound = ties.get(a.id * 4096 + b.id) ?? 0
      let base = b.reputation * 0.5 + bound + stanceLean[a.policy.stances[b.id] ?? 'neutral']
      base += a.culture === b.culture ? 10 : -12 * a.personality.xenophobia
      if (bordering) base -= 6 + 10 * a.personality.aggression
      const share = b.stats.power / total
      if (share > 0.25 && bordering) base -= (share - 0.25) * 150
      if (hostile(f, a.id, b.id)) base -= 50
      r.opinion = clamp(r.opinion + (base - r.opinion) * 0.08, -100, 100)
      r.trust = clamp(r.trust + (bound > 0 ? 1.5 : r.trust < 30 ? 0.5 : -0.5), 0, 100)
    }
  }
}
