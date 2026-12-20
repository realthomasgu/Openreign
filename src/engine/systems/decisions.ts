import { type Frame, clamp, emit, hostile } from '../frame.ts'
import { plan } from '../regent/policy.ts'
import { branches } from '../techs.ts'
import type { Action, Civ, Decision } from '../types.ts'
import { measure } from './census.ts'
import { breach, shift, treatyOf } from './diplomacy.ts'
import { orderStrike } from './nuclear.ts'
import { propose, respond } from './proposals.ts'
import { declare } from './war.ts'

const stances = ['ally', 'friendly', 'neutral', 'rival', 'enemy']
const doctrines = ['no_first_use', 'retaliate', 'first_strike']

// carries out one action. Returns why not when the world forbids it.
function act(f: Frame, civ: Civ, action: Action, message: string): string | null {
  const { world } = f
  switch (action.type) {
    case 'declare_war':
      return declare(f, civ.id, action.target) ? null : 'cannot declare that war'
    case 'propose_treaty':
      if (action.treaty === 'peace' || action.treaty === 'tribute') return 'use the action made for it'
      return propose(f, civ.id, action.target, action.treaty, action.against ?? -1, message)
        ? null
        : 'cannot propose that'
    case 'respond_proposal': {
      const proposal = world.proposals.find((p) => p.id === action.proposal && p.to === civ.id)
      if (!proposal) return 'no such proposal'
      respond(f, proposal, action.accept)
      return null
    }
    case 'break_treaty': {
      const treaty = treatyOf(world, civ.id, action.target, action.treaty)
      if (!treaty || treaty.type === 'peace') return 'no such treaty to break'
      breach(f, civ.id, treaty)
      return null
    }
    case 'sue_for_peace':
      return propose(f, civ.id, action.target, 'peace', -1, message) ? null : 'not at war with that civ'
    case 'demand_tribute':
      return propose(f, civ.id, action.target, 'tribute', -1, message) ? null : 'cannot demand tribute there'
    case 'send_gift': {
      const to = world.civs[action.target]
      const sum = Math.floor(action.amount)
      if (!to?.alive || to === civ || !(sum > 0) || sum > civ.treasury || hostile(f, civ.id, to.id))
        return 'cannot send that gift'
      civ.treasury -= sum
      to.treasury += sum
      shift(world, to.id, civ.id, Math.min(25, (sum / Math.max(20, to.stats.revenue * 4)) * 25), 3)
      emit(f, 'gift', 0, [civ.id, to.id], -1, `${civ.name} sends ${sum} gold to ${to.name}`)
      return null
    }
    case 'focus_research':
      if (!branches.includes(action.branch)) return 'no such branch'
      civ.policy.focus = action.branch
      return null
    case 'set_tax':
      if (!(action.rate >= 0)) return 'bad tax rate'
      civ.policy.tax = clamp(action.rate, 0.1, 0.6)
      return null
    case 'move_capital': {
      const p = world.provinces[action.province]
      const cost = 100 + civ.stats.revenue * 8
      if (!p || p.owner !== civ.id || p.occupier >= 0 || action.province === civ.capital) return 'cannot move there'
      if (civ.treasury < cost) return 'cannot pay for the move'
      civ.treasury -= cost
      civ.capital = action.province
      measure(f, civ)
      emit(
        f,
        'capital',
        1,
        [civ.id],
        civ.capital,
        `${civ.name} moves its court to ${world.map.cells[civ.capital].name}`,
      )
      return null
    }
    case 'start_nuclear_programme':
      if (!world.config.rules.nuclear || !civ.bonus.fission || civ.nuclear.programme >= 0)
        return 'no programme to start'
      civ.nuclear.programme = 0
      emit(f, 'nuclear_test', 0, [civ.id], civ.capital, `${civ.name} begins a nuclear programme`)
      return null
    case 'set_nuclear_doctrine':
      if (!doctrines.includes(action.doctrine)) return 'no such doctrine'
      civ.nuclear.doctrine = action.doctrine
      return null
    case 'nuclear_strike':
      return orderStrike(f, civ, action.province) ? null : 'no warhead can reach that target'
    default:
      return 'unknown action'
  }
}

function apply(f: Frame, civ: Civ, d: Decision) {
  const { world } = f
  const b = d.budget
  if (b) {
    const parts = [b.military, b.infrastructure, b.research, b.reserves].map((v) => (v > 0 ? v : 0))
    const sum = parts.reduce((x, y) => x + y, 0)
    if (sum > 0) {
      const [military, infrastructure, research] = parts.map((v) => Math.round((v / sum) * 100))
      civ.policy.budget = {
        military,
        infrastructure,
        research,
        reserves: Math.max(0, 100 - military - infrastructure - research),
      }
    }
  }
  if (d.stances) {
    for (const [id, stance] of Object.entries(d.stances)) {
      const other = world.civs[Number(id)]
      if (other?.alive && other !== civ && stances.includes(stance)) civ.policy.stances[other.id] = stance
    }
  }
  if (d.goals) civ.policy.goals = d.goals.slice(0, 3).map((g) => String(g).slice(0, 80))
  const message = (d.message ?? '').slice(0, 300)
  for (const action of (d.actions ?? []).slice(0, 3)) {
    const before = f.events.length
    const why = act(f, civ, action, message)
    if (why) {
      emit(f, 'dropped', 0, [civ.id], -1, `${civ.name}: ${action.type} dropped, ${why}`)
    } else if (message && f.events.length > before) {
      f.events[before].data = { ...f.events[before].data, message }
    }
  }
}

function due(f: Frame, civ: Civ): boolean {
  const tick = f.world.tick
  return tick >= civ.council.next || (civ.council.alarm && tick - civ.council.last >= 8)
}

// councils rule through decisions. A regent civ plans for itself when its council falls due.
export function decide(f: Frame, decisions: Decision[]) {
  const { world } = f
  const cadence = world.config.councilYears * 4
  for (const civ of world.civs) {
    if (!civ.alive) continue
    let d = decisions.find((x) => x.civ === civ.id)
    if (!d && civ.ai === 'regent' && due(f, civ)) d = { civ: civ.id, regent: true }
    if (!d) continue
    apply(f, civ, d.regent ? plan(f, civ) : d)
    civ.council = { next: world.tick + cadence, last: world.tick, alarm: false, asked: false }
  }
}

export function summon(f: Frame) {
  for (const civ of f.world.civs) {
    if (!civ.alive || civ.ai === 'regent' || civ.council.asked || !due(f, civ)) continue
    civ.council.asked = true
    f.councils.push(civ.id)
  }
}
