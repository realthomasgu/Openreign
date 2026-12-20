import { balance } from '../config.ts'
import { type Frame, clamp, emit, held, hostile, yearOf } from '../frame.ts'
import type { Civ, War, World } from '../types.ts'
import { breach, overlordOf, scrap, shift, sign } from './diplomacy.ts'
import { take } from './territory.ts'

export function warBetween(world: World, a: number, b: number): War | undefined {
  return world.wars.find(
    (w) => (w.attackers.includes(a) && w.defenders.includes(b)) || (w.attackers.includes(b) && w.defenders.includes(a)),
  )
}

export function warsOf(world: World, civ: number): War[] {
  return world.wars.filter((w) => w.attackers.includes(civ) || w.defenders.includes(civ))
}

// moves the score toward the civ's side
export function bump(f: Frame, war: War, civ: number, points: number) {
  const sign = war.attackers.includes(civ) ? 1 : -1
  war.score = clamp(war.score + sign * points, -100, 100)
  war.lastGain = f.world.tick
}

function enlist(f: Frame, war: War, civ: number, side: number[]) {
  const { world } = f
  const other = side === war.attackers ? war.defenders : war.attackers
  if (war.attackers.includes(civ) || war.defenders.includes(civ)) return
  if (side.some((ally) => hostile(f, civ, ally))) return
  for (const foe of other) {
    for (const t of world.treaties) if (t.parties.includes(civ) && t.parties.includes(foe)) scrap(f, t)
    shift(world, civ, foe, -30)
    shift(world, foe, civ, -30)
  }
  side.push(civ)
  world.civs[civ].council.alarm = true
  f.stale = true
  emit(
    f,
    'war',
    1,
    [civ, side[0]],
    -1,
    `${world.civs[civ].name} joins ${world.civs[side[0]].name} in the ${war.name}`,
    {
      war: war.id,
    },
  )
}

// allies answer the call, or break their word
function rally(f: Frame, war: War, civ: number, side: number[], foe: number) {
  const { world } = f
  for (const t of [...world.treaties]) {
    if (!t.parties.includes(civ)) continue
    const partner = t.parties[0] === civ ? t.parties[1] : t.parties[0]
    const defends = t.type === 'alliance' && side === war.defenders
    const leagued = t.type === 'coalition' && t.against === foe
    if (t.type !== 'vassalage' && !defends && !leagued) continue
    if (partner === foe || !world.civs[partner].alive) continue
    if (t.type === 'vassalage' || f.rng.chance(0.35 + 0.65 * world.civs[partner].personality.honour)) {
      enlist(f, war, partner, side)
    } else {
      breach(f, partner, t)
    }
  }
}

export function declare(f: Frame, a: number, b: number, cause = 'conquest'): boolean {
  const { world } = f
  const [A, B] = [world.civs[a], world.civs[b]]
  if (a === b || !A?.alive || !B?.alive || hostile(f, a, b)) return false
  const lord = overlordOf(world, a)
  if (lord >= 0 && lord !== b) return false
  if (lord === b) cause = 'independence'
  if (warsOf(world, a).some((w) => w.attackers.includes(b) || w.defenders.includes(b))) return false

  for (const t of [...world.treaties]) {
    if (!t.parties.includes(a) || !t.parties.includes(b)) continue
    if (t.type === 'trade' || t.type === 'tribute' || t.type === 'arms_limit') scrap(f, t)
    else breach(f, a, t)
  }
  const names = {
    conquest: `${A.name}–${B.name} War`,
    independence: `${A.name} War of Independence`,
    succession: `War of the ${B.name} Succession`,
    tribute: `${A.name}–${B.name} Tribute War`,
  }
  const war: War = {
    id: world.nextId++,
    name: names[cause as keyof typeof names] ?? names.conquest,
    attackers: [a],
    defenders: [b],
    start: world.tick,
    score: 0,
    cause,
    lastGain: world.tick,
    nuclear: false,
  }
  world.wars.push(war)
  f.stale = true
  shift(world, b, a, -60, -30)
  shift(world, a, b, -30)
  if (cause === 'conquest') A.reputation = clamp(A.reputation - 5, -100, 100)
  B.council.alarm = true
  emit(f, 'war', 3, [a, b], B.capital, `${A.name} declares war on ${B.name}`, { war: war.id, name: war.name, cause })
  rally(f, war, b, war.defenders, a)
  rally(f, war, a, war.attackers, b)
  return true
}

function finish(f: Frame, war: War, text: string) {
  const { world } = f
  world.wars = world.wars.filter((w) => w !== war)
  f.stale = true
  for (const a of war.attackers) {
    for (const d of war.defenders) {
      if (!world.civs[a].alive || !world.civs[d].alive) continue
      sign(f, 'peace', a, d)
      shift(world, a, d, 10)
      shift(world, d, a, 10)
    }
  }
  const members = [...war.attackers, ...war.defenders]
  for (const civ of members) {
    for (const id of held(f, civ)) {
      const p = world.provinces[id]
      if (p.occupier >= 0 && !hostile(f, civ, p.occupier)) {
        p.occupier = -1
        p.siege = 0
      }
    }
  }
  for (const army of world.armies) if (members.includes(army.owner)) army.path = []
  emit(f, 'peace', 2, [war.attackers[0], war.defenders[0]], -1, text, {
    war: war.id,
    name: war.name,
    score: Math.round(war.score),
    years: yearOf(world) - yearOf(world, war.start),
  })
}

// peace on the terms the score supports
export function settle(f: Frame, war: War) {
  const { world } = f
  const lead = Math.abs(war.score)
  const winners = war.score >= 0 ? war.attackers : war.defenders
  const losers = war.score >= 0 ? war.defenders : war.attackers
  const [victor, beaten] = [world.civs[winners[0]], world.civs[losers[0]]]
  if (war.cause === 'succession' && lead >= 30 && winners.length === 1 && losers.length === 1) {
    absorb(f, victor, beaten, `${victor.name} wins the ${war.name} and rules the whole realm again`)
    return
  }
  let ceded = 0
  for (const id of losers) {
    const loser = world.civs[id]
    const lost = held(f, id).filter((p) => winners.includes(world.provinces[p].occupier))
    const quota = lead < 10 ? 0 : Math.ceil(loser.stats.provinces * (lead / 100) * 0.8)
    // the capital goes last, and only after a rout
    lost.sort((p, q) => Number(p === loser.capital) - Number(q === loser.capital) || p - q)
    for (const p of lost.slice(0, quota)) {
      if (p === loser.capital && lead < 70) continue
      world.provinces[p].unrest = Math.min(1, world.provinces[p].unrest + 0.15)
      take(f, p, world.provinces[p].occupier)
      ceded++
    }
  }
  let text = `${victor.name} and ${beaten.name} end the ${war.name} with no gains`
  if (ceded > 0) text = `${beaten.name} cedes ${ceded} ${ceded === 1 ? 'province' : 'provinces'} to end the ${war.name}`
  if (lead >= 25) {
    victor.legitimacy = Math.min(1, victor.legitimacy + 0.1)
    beaten.legitimacy = Math.max(0, beaten.legitimacy - 0.15)
  }
  finish(f, war, text)
  if (!victor.alive || !beaten.alive || held(f, beaten.id).length === 0) return
  if (lead >= 75 && overlordOf(world, beaten.id) < 0 && overlordOf(world, victor.id) < 0) {
    sign(f, 'vassalage', victor.id, beaten.id)
    emit(f, 'treaty', 2, [victor.id, beaten.id], beaten.capital, `${beaten.name} becomes a vassal of ${victor.name}`)
  } else if (lead >= 40) {
    sign(f, 'tribute', victor.id, beaten.id)
    emit(f, 'tribute', 1, [victor.id, beaten.id], -1, `${beaten.name} pays tribute to ${victor.name}`)
  }
}

// one member makes its own peace and goes home
export function withdraw(f: Frame, war: War, civ: number) {
  const { world } = f
  const mine = war.attackers.includes(civ) ? war.attackers : war.defenders
  const theirs = mine === war.attackers ? war.defenders : war.attackers
  if (mine.length < 2) {
    settle(f, war)
    return
  }
  if (mine === war.attackers) war.attackers = mine.filter((c) => c !== civ)
  else war.defenders = mine.filter((c) => c !== civ)
  f.stale = true
  for (const foe of theirs) sign(f, 'peace', civ, foe)
  for (const p of world.provinces) {
    if (p.occupier < 0 || p.owner < 0) continue
    if ((p.occupier === civ && theirs.includes(p.owner)) || (p.owner === civ && theirs.includes(p.occupier))) {
      p.occupier = -1
      p.siege = 0
    }
  }
  for (const army of world.armies) if (army.owner === civ) army.path = []
  emit(f, 'peace', 1, [civ, theirs[0]], -1, `${world.civs[civ].name} leaves the ${war.name}`, { war: war.id })
}

export function die(f: Frame, civ: Civ, text: string) {
  const { world } = f
  civ.alive = false
  civ.fell = world.tick
  world.armies = world.armies.filter((a) => a.owner !== civ.id && a.against !== civ.id)
  world.wings = world.wings.filter((w) => w.owner !== civ.id)
  world.treaties = world.treaties.filter((t) => !t.parties.includes(civ.id))
  world.proposals = world.proposals.filter((p) => p.from !== civ.id && p.to !== civ.id)
  world.launches = world.launches.filter((l) => l.from !== civ.id)
  for (const p of world.provinces) if (p.occupier === civ.id) p.occupier = -1
  for (const war of [...world.wars]) {
    war.attackers = war.attackers.filter((c) => c !== civ.id)
    war.defenders = war.defenders.filter((c) => c !== civ.id)
    if (war.attackers.length === 0 || war.defenders.length === 0) {
      world.wars = world.wars.filter((w) => w !== war)
      const side = war.attackers[0] ?? war.defenders[0]
      emit(f, 'peace', 1, side === undefined ? [civ.id] : [side, civ.id], -1, `The ${war.name} ends with the fall of ${civ.name}`, {
        war: war.id,
        name: war.name,
        score: Math.round(war.score),
        years: yearOf(world) - yearOf(world, war.start),
      })
      for (const p of world.provinces) {
        if (p.occupier >= 0 && p.owner >= 0 && !warBetween(world, p.owner, p.occupier)) p.occupier = -1
      }
    }
  }
  f.stale = true
  const age = yearOf(world) - yearOf(world, civ.founded)
  emit(f, 'fall', age >= 100 ? 3 : 2, [civ.id], civ.capital, text, { years: age })
}

// all the loser's land passes to the winner
function absorb(f: Frame, winner: Civ, loser: Civ, text: string) {
  loser.alive = false
  for (const id of [...held(f, loser.id)]) take(f, id, winner.id)
  die(f, loser, text)
}

// yearly: an old, small vassal may pass to its overlord
export function unions(f: Frame) {
  const { world } = f
  for (const t of [...world.treaties]) {
    if (t.type !== 'vassalage' || world.tick - t.start < 160) continue
    const [lord, vassal] = [world.civs[t.parties[0]], world.civs[t.parties[1]]]
    if (vassal.stats.provinces > lord.stats.provinces * 0.5 || warsOf(world, vassal.id).length > 0) continue
    if (f.rng.chance(0.03)) absorb(f, lord, vassal, `${lord.name} inherits ${vassal.name}`)
  }
}

export function bury(f: Frame) {
  for (const civ of f.world.civs) {
    if (civ.alive && held(f, civ.id).length === 0) die(f, civ, `${civ.name} is no more`)
  }
}

export function wars(f: Frame) {
  const { world } = f
  const cost = world.config.rules.warCost
  for (const war of [...world.wars]) {
    let swing = 0
    for (const attacking of [true, false]) {
      for (const id of attacking ? [...war.attackers] : [...war.defenders]) {
        const civ = world.civs[id]
        const land = held(f, id)
        const lost = land.filter((p) => world.provinces[p].occupier >= 0)
        civ.exhaustion = Math.min(1, civ.exhaustion + (0.002 + (0.012 * lost.length) / Math.max(1, land.length)) * cost)
        swing += (attacking ? -1 : 1) * lost.length

        // a civ with no free land left is carved up by its occupiers
        if (land.length > 0 && lost.length === land.length) {
          const takers = new Set<number>()
          civ.alive = false
          for (const p of land) {
            takers.add(world.provinces[p].occupier)
            world.provinces[p].unrest = Math.min(1, world.provinces[p].unrest + 0.2)
            take(f, p, world.provinces[p].occupier)
          }
          const names = [...takers].map((t) => world.civs[t].name).join(' and ')
          die(f, civ, `${civ.name} falls to ${names}`)
        }
      }
    }
    if (!world.wars.includes(war)) continue
    war.score = clamp(war.score + clamp(swing, -6, 6) * 0.04, -100, 100)
    if (world.tick - war.lastGain > balance.staleWar) settle(f, war)
  }
}
