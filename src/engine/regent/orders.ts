import { balance } from '../config.ts'
import { type Frame, friendly, held, hostile, route } from '../frame.ts'
import { atHome, open, raise } from '../systems/armies.ts'
import { quality } from '../systems/census.ts'
import { buildCost, maxLevel } from '../systems/construction.ts'
import { foodCap, manCost } from '../systems/economy.ts'
import { canReach, orderStrike } from '../systems/nuclear.ts'
import { colonise, colonyCost } from '../systems/territory.ts'
import { warsOf } from '../systems/war.ts'
import type { Army, Building, Civ, Project } from '../types.ts'
import { answer } from './answers.ts'

function seatOf(f: Frame, civ: Civ): number {
  const { world } = f
  if (world.provinces[civ.capital].occupier < 0) return civ.capital
  let best = -1
  for (const id of held(f, civ.id)) {
    const p = world.provinces[id]
    if (p.occupier < 0 && (best < 0 || p.population > world.provinces[best].population)) best = id
  }
  return best
}

function recruit(f: Frame, civ: Civ, mine: Army[], fighting: boolean) {
  const { world } = f
  const s = civ.stats
  const price = manCost(civ)
  const sustain = s.military / (balance.armyUpkeep * price)
  const manpower = s.population * balance.manpower * (fighting ? 1.6 : 1)
  let want = Math.min(manpower, sustain * (fighting ? 1.2 : 0.85))
  if (world.treaties.some((t) => t.type === 'arms_limit' && t.parties.includes(civ.id))) want *= 0.7

  if (s.army > want * 1.4 && !fighting && mine.length > 0) {
    const largest = mine.reduce((a, b) => (b.strength > a.strength ? b : a))
    largest.strength = Math.floor(largest.strength * 0.85)
    return
  }
  if (s.army >= want * 0.92) return
  const seat = seatOf(f, civ)
  if (seat < 0) return
  const home = world.provinces[seat]
  const batch = Math.floor(Math.min(want - s.army, civ.muster / (balance.recruitCost * price), home.population * 0.2))
  if (batch < balance.minArmy * 2) return
  civ.muster -= batch * balance.recruitCost * price
  home.population -= batch
  s.army += batch

  const cap = Math.min(6, 1 + Math.floor(s.provinces / 8))
  const here = mine.find((a) => a.province === seat)
  if (here && (mine.length >= cap || here.strength < want / cap)) {
    here.strength += batch
  } else if (mine.length < cap) {
    mine.push(raise(world, civ.id, seat, batch))
  } else {
    const safe = mine.filter((a) => atHome(f, civ.id, a.province))
    const pool = safe.length > 0 ? safe : mine
    pool.reduce((a, b) => (b.strength < a.strength ? b : a)).strength += batch
  }
}

function airForce(f: Frame, civ: Civ, mine: Army[], fighting: boolean) {
  const { world } = f
  if (!civ.bonus.air) return
  const { cells } = world.map
  const wings = world.wings.filter((w) => w.owner === civ.id)
  const seat = seatOf(f, civ)
  if (seat < 0) return
  if (wings.length < Math.min(6, Math.floor(civ.stats.military / 40)) && civ.muster >= balance.wingCost) {
    civ.muster -= balance.wingCost
    world.wings.push({ id: world.nextId++, owner: civ.id, base: seat, strength: 100, mission: -1 })
  }
  for (const wing of wings) {
    const p = world.provinces[wing.base]
    if (p.owner !== civ.id || p.occupier >= 0) wing.base = seat
  }
  if (!fighting || mine.length === 0 || (world.tick + civ.id) % 4 !== 0) return

  // base the wings beside the largest army
  const front = cells[mine.reduce((a, b) => (b.strength > a.strength ? b : a)).province]
  let best = seat
  let bestGap = Infinity
  for (const id of held(f, civ.id)) {
    if (world.provinces[id].occupier >= 0) continue
    const [dx, dy] = [cells[id].x - front.x, cells[id].y - front.y]
    if (dx * dx + dy * dy < bestGap) {
      best = id
      bestGap = dx * dx + dy * dy
    }
  }
  for (const wing of wings) wing.base = best
}

function chooseProject(f: Frame, civ: Civ) {
  const { world } = f
  if (civ.project || civ.works < 40) return
  const top = maxLevel(civ)
  const greed = civ.personality.greed
  let best: Project | null = null
  let bestScore = 0
  for (const id of held(f, civ.id)) {
    const p = world.provinces[id]
    if (p.occupier >= 0) continue
    const cell = world.map.cells[id]
    const crowd = Math.sqrt(p.population / 1000)
    const tense = f.links[id].some((n) => {
      const other = world.provinces[n].owner
      const stance = civ.policy.stances[other]
      return other >= 0 && other !== civ.id && (stance === 'rival' || stance === 'enemy')
    })
    const worth: Record<Building, number> = {
      farms: cell.yields.food * (p.population / Math.max(1, foodCap(world, id))) * 1.2,
      markets: cell.yields.wealth * crowd * (0.8 + 0.6 * greed),
      roads: 0.3 * crowd + 0.08 * p.remote,
      forts: (id === civ.capital ? 1.2 : 0) + (tense ? 1.5 : 0) + 1.5 * p.unrest,
    }
    for (const kind of ['farms', 'markets', 'roads', 'forts'] as const) {
      const level = p.buildings[kind]
      const score = worth[kind] / buildCost(level)
      if (level < top && score > bestScore) {
        best = { province: id, kind }
        bestScore = score
      }
    }
  }
  civ.project = best
}

function settleLand(f: Frame, civ: Civ, fighting: boolean) {
  const { world } = f
  const s = civ.stats
  const keen = civ.personality.expansionism
  if (world.tick < civ.colonyAt || civ.treasury < colonyCost(civ) * 1.3 || civ.stability < 0.35) return
  if (fighting && civ.exhaustion > 0.3) return
  if (s.load > s.capacity * (0.8 + 0.3 * keen)) return
  const { cells } = world.map
  let best = -1
  let bestScore = -Infinity
  for (const id of held(f, civ.id)) {
    for (const n of f.links[id]) {
      const p = world.provinces[n]
      if (p.owner !== -1) continue
      const y = cells[n].yields
      let score = 2 * y.food + y.wealth + 0.5 * y.materials + (cells[n].resource ? 2 : 0)
      if (cells[id].seaLanes.includes(n)) score -= 2.5
      if (p.culture === civ.culture) score += 1
      if (score > bestScore) {
        best = n
        bestScore = score
      }
    }
  }
  const gap = (balance.colonyGap / world.config.rules.colonisation) * (1.4 - 0.8 * keen)
  civ.colonyAt = world.tick + Math.max(1, Math.round(gap))
  if (best >= 0) colonise(f, civ, best)
}

function command(f: Frame, civ: Civ, mine: Army[], fighting: boolean) {
  const { world } = f
  if (mine.length === 0) return
  const grade = quality(civ)
  // where the enemy stands, and how strong
  const threat = new Map<number, number>()
  for (const other of world.armies) {
    if (other.owner === civ.id) continue
    const rebel = other.owner < 0 && other.against === civ.id
    if (!rebel && (other.owner < 0 || !hostile(f, civ.id, other.owner))) continue
    const weight = other.strength * (rebel ? grade * 0.7 : quality(world.civs[other.owner]))
    threat.set(other.province, (threat.get(other.province) ?? 0) + weight)
  }
  if (!fighting && threat.size === 0) {
    garrison(f, civ, mine)
    return
  }

  if (fighting) {
    for (const a of mine) {
      for (const b of mine) {
        if (a.id < b.id && a.province === b.province && a.strength > 0 && b.strength > 0) {
          a.morale = (a.morale * a.strength + b.morale * b.strength) / (a.strength + b.strength)
          a.strength += b.strength
          b.strength = 0
        }
      }
    }
    world.armies = world.armies.filter((a) => a.strength > 0)
  }

  for (const army of mine) {
    if (army.strength <= 0 || threat.has(army.province)) continue
    if (army.path.length > 0 && (world.tick + army.id) % 4 !== 0) continue
    const might = army.strength * grade
    const beatable = (id: number) => (threat.get(id) ?? 0) < might * 1.4
    const worn = army.supply < 0.3 && army.morale < 0.45
    const wanted = (id: number) => {
      if (!beatable(id)) return false
      if (threat.has(id)) return true
      const p = world.provinces[id]
      const holder = p.occupier >= 0 ? p.occupier : p.owner
      return holder >= 0 && hostile(f, civ.id, holder)
    }
    let path = worn ? null : route(f, army.province, (id) => open(f, civ.id, id) && beatable(id), wanted, 14)
    if (!path && !atHome(f, civ.id, army.province)) {
      path = route(
        f,
        army.province,
        (id) => open(f, civ.id, id),
        (id) => atHome(f, civ.id, id) && !threat.has(id),
        20,
      )
    }
    army.path = path ?? []
  }
}

// peacetime: one army at the capital, the rest where unrest runs highest
function garrison(f: Frame, civ: Civ, mine: Army[]) {
  const { world } = f
  if ((world.tick + civ.id) % 8 !== 0) return
  const posts = held(f, civ.id)
    .filter((id) => id !== civ.capital)
    .sort((a, b) => world.provinces[b].unrest - world.provinces[a].unrest || a - b)
  mine.forEach((army, i) => {
    const post = i === 0 ? civ.capital : posts[i - 1]
    if (post === undefined || army.province === post) return
    const own = (id: number) => world.provinces[id].owner >= 0 && friendly(f, civ.id, world.provinces[id].owner)
    const there = (id: number) => id === post
    army.path =
      route(f, army.province, own, there, 30) ?? route(f, army.province, (id) => open(f, civ.id, id), there, 30) ?? []
  })
}

function nukes(f: Frame, civ: Civ) {
  const { world } = f
  const n = civ.nuclear
  if (n.warheads < 1 || civ.ai !== 'regent' || (world.tick + civ.id) % 4 !== 0) return
  for (const war of warsOf(world, civ.id)) {
    const attacking = war.attackers.includes(civ.id)
    const enemies = attacking ? war.defenders : war.attackers
    const view = attacking ? war.score : -war.score
    const theirs = enemies.reduce((sum, id) => sum + world.civs[id].nuclear.warheads, 0)
    const cornered = world.provinces[civ.capital].occupier >= 0 || civ.stats.occupied > civ.stats.provinces * 0.4
    let go = war.nuclear
    if (!go && n.doctrine === 'first_strike')
      go = theirs === 0 ? view < 15 : n.warheads >= theirs * 3 && civ.personality.risk > 0.5
    if (!go && n.doctrine === 'retaliate') go = cornered
    if (!go) continue
    const targets = enemies
      .flatMap((id) => held(f, id))
      .filter((id) => !world.provinces[id].crater && world.provinces[id].occupier < 0 && canReach(f, civ, id))
      .sort((a, b) => world.provinces[b].population - world.provinces[a].population || a - b)
    for (const id of targets.slice(0, theirs === 0 ? 1 : 3)) orderStrike(f, civ, id)
  }
}

// day-to-day rule for each civ, within the policy its council set
export function regent(f: Frame) {
  const { world } = f
  for (const civ of world.civs) {
    if (!civ.alive) continue
    answer(f, civ)
    // accepting a lost succession war ends the civ
    if (!civ.alive) continue
    const fighting = warsOf(world, civ.id).length > 0
    const mine = world.armies.filter((a) => a.owner === civ.id)
    recruit(f, civ, mine, fighting)
    airForce(f, civ, mine, fighting)
    chooseProject(f, civ)
    settleLand(f, civ, fighting)
    command(f, civ, mine, fighting)
    nukes(f, civ)
  }
}
