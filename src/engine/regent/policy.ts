import { balance } from '../config.ts'
import { type Frame, held, hostile, near } from '../frame.ts'
import { overlordOf, relation, treatyOf } from '../systems/diplomacy.ts'
import { foodCap } from '../systems/economy.ts'
import { deterrent } from '../systems/nuclear.ts'
import { warsOf } from '../systems/war.ts'
import type { Action, Civ, Decision, Stance } from '../types.ts'

// a civ's weight with its sworn friends behind it
function backed(f: Frame, civ: Civ): number {
  let power = civ.stats.power
  for (const t of f.world.treaties) {
    if (!t.parties.includes(civ.id) || (t.type !== 'alliance' && t.type !== 'vassalage')) continue
    const partner = f.world.civs[t.parties[0] === civ.id ? t.parties[1] : t.parties[0]]
    power += partner.stats.power * 0.6
  }
  return power
}

function appetite(f: Frame, civ: Civ, target: Civ, landHungry: boolean): number {
  const { world } = f
  const p = civ.personality
  const ratio = backed(f, civ) / Math.max(1, backed(f, target))
  if (ratio < 0.9 - 0.3 * p.risk) return -9
  const stance = civ.policy.stances[target.id]
  let want = 0.2 + 1.4 * p.aggression + (landHungry ? 0.6 * p.expansionism : 0) - relation(civ, target.id).opinion / 120
  want += Math.min(0.8, (ratio - 1) * 0.4)
  // dear wars cool the blood
  want -= 0.4 * (world.config.rules.warCost - 1)
  if (target.culture !== civ.culture) want += 0.3 * p.xenophobia
  if (target.stability < 0.35) want += 0.4
  if (warsOf(world, target.id).length > 0) want += 0.35
  if (stance === 'rival') want += 0.3
  if (stance === 'enemy') want += 0.6

  const pledged = ['non_aggression', 'peace', 'alliance'] as const
  if (pledged.some((type) => treatyOf(world, civ.id, target.id, type))) want -= 1.2 + 3 * p.honour
  if (treatyOf(world, civ.id, target.id, 'trade')) want -= 0.3
  want -= 2 * civ.exhaustion + 0.4 * p.patience
  if (civ.stability < 0.4) want -= 0.8
  if (civ.treasury < 0) want -= 0.6
  if (civ.stats.load > civ.stats.capacity * 1.3) want -= 0.5
  const warheads = deterrent(f, target)
  if (warheads > 0) want -= (1.5 + 0.2 * warheads) * (1.2 - 0.6 * p.risk)
  else if (civ.nuclear.warheads > 0) want += 0.3
  return want
}

function housekeeping(f: Frame, civ: Civ, fighting: boolean) {
  const { world } = f
  const p = civ.personality
  civ.policy.tax = civ.treasury < 0 ? 0.4 : civ.stability < 0.35 ? 0.24 : 0.3 + 0.06 * (p.greed - 0.5)
  let crowded = 0
  const land = held(f, civ.id)
  for (const id of land) if (world.provinces[id].population > foodCap(world, id) * 0.85) crowded++
  if (fighting || p.aggression > 0.75) civ.policy.focus = 'war'
  else if (crowded > land.length * 0.6) civ.policy.focus = 'farming'
  else if (civ.stats.load > civ.stats.capacity) civ.policy.focus = 'statecraft'
  else civ.policy.focus = null
  if (p.aggression > 0.7 && p.risk > 0.55) civ.nuclear.doctrine = 'first_strike'
  else if (p.honour > 0.6 && p.aggression < 0.5) civ.nuclear.doctrine = 'no_first_use'
  else civ.nuclear.doctrine = 'retaliate'
}

// the regent's turn at the council table
export function plan(f: Frame, civ: Civ): Decision {
  const { world } = f
  const p = civ.personality
  const s = civ.stats
  const fights = warsOf(world, civ.id)
  const fighting = fights.length > 0
  const alive = world.civs.filter((c) => c.alive)
  const total = alive.reduce((sum, c) => sum + c.stats.power, 0) || 1
  const neighbours = near(f, civ.id).map((id) => world.civs[id])
  const lord = overlordOf(world, civ.id)
  const freeLand = held(f, civ.id).some((id) => f.links[id].some((n) => world.provinces[n].owner === -1))
  housekeeping(f, civ, fighting)

  const threat = neighbours.find((n) => n.stats.power / total > 0.25 && n.stats.power > s.power * 1.3)
  const stances: Record<number, Stance> = {}
  let pressed = false
  for (const n of neighbours) {
    const opinion = relation(civ, n.id).opinion
    const bound = treatyOf(world, civ.id, n.id, 'alliance') || treatyOf(world, civ.id, n.id, 'vassalage')
    if (hostile(f, civ.id, n.id) || opinion < -55) stances[n.id] = 'enemy'
    else if (bound) stances[n.id] = 'ally'
    else if (n === threat || opinion < -20) stances[n.id] = 'rival'
    else if (opinion > 35) stances[n.id] = 'friendly'
    else stances[n.id] = 'neutral'
    if ((stances[n.id] === 'rival' || stances[n.id] === 'enemy') && n.stats.power > s.power * 0.8) pressed = true
  }

  const budget = {
    military: 16 + 20 * p.aggression + (fighting ? 30 : pressed ? 12 : 0),
    infrastructure: 30 + 10 * p.greed,
    research: 22 + 12 * p.patience,
    reserves:
      12 +
      8 * p.expansionism +
      (civ.treasury < 0 ? 25 : 0) +
      (civ.nuclear.programme >= 0 && civ.nuclear.programme < 1 ? 15 : 0),
  }
  if (civ.treasury > 200 + s.revenue * 60) budget.reserves = 2

  const goals: string[] = []
  if (fighting) goals.push(`Win the ${fights[0].name}`)
  if (s.load > s.capacity * 1.15) goals.push('Hold the realm together')
  if (threat) goals.push(`Contain ${threat.name}`)
  if (freeLand && !fighting) goals.push('Settle the open frontier')
  if (goals.length === 0) goals.push('Grow rich and learned')

  const options: { score: number; action: Action }[] = []
  const offer = (score: number, action: Action) => options.push({ score, action })

  for (const war of fights) {
    const attacking = war.attackers.includes(civ.id)
    const view = attacking ? war.score : -war.score
    const foe = attacking ? war.defenders[0] : war.attackers[0]
    const stalled = world.tick - war.lastGain > 24
    if (view < -20 || civ.exhaustion > 0.6 || stalled) {
      offer(4, { type: 'sue_for_peace', target: foe })
    }
  }

  if (lord >= 0) {
    const master = world.civs[lord]
    const weak = master.stats.power < s.power * 1.5 || master.stability < 0.3
    if (weak && !fighting && p.honour < 0.7) offer(3, { type: 'declare_war', target: lord })
  } else if (!fighting && civ.founded < world.tick - 40) {
    let best: Civ | null = null
    let bestWant: number = balance.warWant
    for (const n of neighbours) {
      // young states get a few years to find their feet
      if (n.founded > world.tick - 60) continue
      const want = appetite(f, civ, n, !freeLand) + f.rng.range(-0.25, 0.25)
      if (want > bestWant) {
        best = n
        bestWant = want
      }
    }
    if (best) offer(3 + bestWant, { type: 'declare_war', target: best.id })
  }

  for (const n of neighbours) {
    if (hostile(f, civ.id, n.id)) continue
    const r = relation(civ, n.id)
    const stance = stances[n.id]
    const cold = stance === 'rival' || stance === 'enemy'
    const ratio = n.stats.power / Math.max(1, s.power)
    if (!treatyOf(world, civ.id, n.id, 'trade') && r.opinion > -15 && stance !== 'enemy') {
      offer(1 + p.greed, { type: 'propose_treaty', target: n.id, treaty: 'trade' })
    }
    if (ratio > 1.3 && p.aggression < 0.6 && !treatyOf(world, civ.id, n.id, 'non_aggression') && r.opinion > -40) {
      offer(1.6 - p.risk, { type: 'propose_treaty', target: n.id, treaty: 'non_aggression' })
    }
    if (threat && n !== threat && !cold && r.opinion > 10 && !treatyOf(world, civ.id, n.id, 'coalition')) {
      if (near(f, threat.id).includes(n.id)) {
        offer(2, { type: 'propose_treaty', target: n.id, treaty: 'coalition', against: threat.id })
      }
    }
    if (pressed && !cold && r.opinion > 30 && r.trust > 35 && !treatyOf(world, civ.id, n.id, 'alliance')) {
      offer(1.5, { type: 'propose_treaty', target: n.id, treaty: 'alliance' })
    }
    const bound = treatyOf(world, civ.id, n.id, 'tribute') || treatyOf(world, civ.id, n.id, 'vassalage')
    if (ratio < 0.2 && !bound && p.expansionism > 0.5 && lord < 0) {
      offer(1 + p.expansionism, { type: 'propose_treaty', target: n.id, treaty: 'vassalage' })
    } else if (ratio < 0.35 && !bound && p.greed > 0.5 && p.aggression > 0.35) {
      offer(0.8 + p.greed, { type: 'demand_tribute', target: n.id })
    }
    if (ratio > 1.5 && r.opinion < 0 && p.patience > 0.5 && civ.treasury > 100 + s.revenue * 20) {
      offer(0.9, { type: 'send_gift', target: n.id, amount: civ.treasury * 0.15 })
    }
    const armed = civ.nuclear.warheads > 0 && n.nuclear.warheads > 0
    if (armed && p.patience > 0.5 && r.opinion > 0 && !treatyOf(world, civ.id, n.id, 'arms_limit')) {
      offer(1.2, { type: 'propose_treaty', target: n.id, treaty: 'arms_limit' })
    }
  }

  // a tributary that has outgrown its master stops paying
  for (const t of world.treaties) {
    if (t.type !== 'tribute' || t.parties[1] !== civ.id) continue
    const master = world.civs[t.parties[0]]
    if (master.stats.power < s.power * 0.9 && p.honour < 0.6)
      offer(2, { type: 'break_treaty', target: master.id, treaty: 'tribute' })
  }

  const n = civ.nuclear
  if (world.config.rules.nuclear && civ.bonus.fission && n.programme < 0 && civ.treasury > 0) {
    const race = alive.some((c) => c.id !== civ.id && c.nuclear.programme >= 0)
    if (race || fighting || pressed || p.aggression > 0.3) offer(5, { type: 'start_nuclear_programme' })
  }

  options.sort((a, b) => b.score - a.score)
  return { civ: civ.id, budget, stances, goals: goals.slice(0, 3), actions: options.slice(0, 3).map((o) => o.action) }
}
