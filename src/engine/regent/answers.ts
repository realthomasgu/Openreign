import { type Frame, near } from '../frame.ts'
import { relation, treatyOf } from '../systems/diplomacy.ts'
import { respond } from '../systems/proposals.ts'
import { warBetween } from '../systems/war.ts'
import type { Civ, Proposal } from '../types.ts'

function wants(f: Frame, civ: Civ, p: Proposal): boolean {
  const { world } = f
  const from = world.civs[p.from]
  const r = relation(civ, from.id)
  const me = civ.personality
  const ratio = from.stats.power / Math.max(1, civ.stats.power)
  const stance = civ.policy.stances[from.id] ?? 'neutral'
  const cold = stance === 'rival' || stance === 'enemy'
  switch (p.type) {
    case 'trade':
      return r.opinion > -15 && stance !== 'enemy'
    case 'non_aggression':
      return ratio > 1.3 || (r.opinion > 10 && !cold && me.aggression < 0.6)
    case 'alliance':
      return r.opinion > 20 && r.trust > 30 && !cold
    case 'coalition': {
      const target = world.civs[p.against]
      if (treatyOf(world, civ.id, target.id, 'alliance')) return false
      return r.opinion > -20 && (relation(civ, target.id).opinion < 0 || target.stats.power > civ.stats.power * 1.5)
    }
    case 'vassalage':
      return ratio > 4 && me.risk < 0.6 && near(f, civ.id).includes(from.id)
    case 'tribute':
      return ratio > 2.5 && me.risk < 0.75
    case 'arms_limit':
      return r.opinion > 0 && me.patience > 0.4
    case 'peace': {
      const war = warBetween(world, civ.id, from.id)
      if (!war) return false
      const view = war.attackers.includes(civ.id) ? war.score : -war.score
      // press on while the war is young and going well
      return view <= -15 || view >= 45 || civ.exhaustion > 0.55 || world.tick - war.lastGain > 24
    }
  }
}

// a council gets two years to answer before the regent does it
export function answer(f: Frame, civ: Civ) {
  const { world } = f
  for (const p of [...world.proposals]) {
    if (p.to !== civ.id || p.tick === world.tick) continue
    if (civ.ai !== 'regent' && world.tick - p.tick < 8) continue
    if (world.proposals.includes(p)) respond(f, p, wants(f, civ, p))
  }
}
