import { type Frame, emit, hostile } from '../frame.ts'
import type { Proposal, TreatyType } from '../types.ts'
import { overlordOf, shift, sign, treatyNames, treatyOf } from './diplomacy.ts'
import { settle, warBetween, withdraw } from './war.ts'

// vassalage: `from` would be overlord. Tribute: `from` would be paid.
export function propose(f: Frame, from: number, to: number, type: TreatyType, against = -1, message = ''): boolean {
  const { world } = f
  if (from === to || !world.civs[from]?.alive || !world.civs[to]?.alive) return false
  if (world.proposals.some((p) => p.from === from && p.to === to && p.type === type)) return false
  if ((type === 'peace') !== hostile(f, from, to)) return false
  if (type !== 'peace' && treatyOf(world, from, to, type)) return false
  if (type === 'coalition' && (!world.civs[against]?.alive || against === from || against === to)) return false
  if (type === 'vassalage' && (overlordOf(world, to) >= 0 || overlordOf(world, from) >= 0)) return false
  world.proposals.push({ id: world.nextId++, from, to, type, against, tick: world.tick, message })
  world.civs[to].council.alarm = true
  return true
}

export function respond(f: Frame, proposal: Proposal, accept: boolean) {
  const { world } = f
  world.proposals = world.proposals.filter((p) => p !== proposal)
  const { from, to, type } = proposal
  const [A, B] = [world.civs[from], world.civs[to]]
  if (!A.alive || !B.alive) return
  if (!accept) {
    shift(world, from, to, type === 'tribute' ? -15 : -5)
    if (type === 'tribute') emit(f, 'tribute', 1, [to, from], -1, `${B.name} refuses to pay tribute to ${A.name}`)
    return
  }
  if (type === 'peace') {
    const war = warBetween(world, from, to)
    if (!war) return
    const leaders = [war.attackers[0], war.defenders[0]]
    if (leaders.includes(from) && leaders.includes(to)) settle(f, war)
    else withdraw(f, war, leaders.includes(from) ? to : from)
    return
  }
  if (hostile(f, from, to) || treatyOf(world, from, to, type)) return
  sign(f, type, from, to, proposal.against)
  const data: Record<string, string> = { treaty: type }
  if (proposal.message) data.message = proposal.message
  if (type === 'vassalage') {
    emit(f, 'treaty', 2, [from, to], B.capital, `${B.name} becomes a vassal of ${A.name}`, data)
  } else if (type === 'tribute') {
    emit(f, 'tribute', 1, [from, to], -1, `${B.name} agrees to pay tribute to ${A.name}`, data)
  } else if (type === 'coalition') {
    const foe = world.civs[proposal.against].name
    emit(
      f,
      'treaty',
      2,
      [from, to, proposal.against],
      -1,
      `${A.name} and ${B.name} form a coalition against ${foe}`,
      data,
    )
  } else {
    emit(
      f,
      'treaty',
      type === 'alliance' ? 2 : 1,
      [from, to],
      -1,
      `${A.name} and ${B.name} sign a ${treatyNames[type]}`,
      data,
    )
  }
}
