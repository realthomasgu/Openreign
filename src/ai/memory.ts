import type { Event, World } from '../engine/types.ts'

type Ledger = { grudges: string[]; debts: string[] }

// what a realm's council remembers. It outlives rulers.
export type Memory = { chronicle: string[]; ledger: Record<number, Ledger> }

const keep = { chronicle: 10, ledger: 3 }

function entry(memory: Memory, other: number): Ledger {
  return (memory.ledger[other] ??= { grudges: [], debts: [] })
}

function push(list: string[], text: string, limit: number) {
  list.push(text)
  if (list.length > limit) list.shift()
}

// [subject, object] events that a realm holds against the subject, or owes it for
const grudges: Partial<Record<Event['type'], string>> = {
  war: 'declared war on you',
  betrayal: 'broke a treaty with you',
  nuclear_strike: 'struck you with a nuclear weapon',
}
const debts: Partial<Record<Event['type'], string>> = {
  gift: 'sent you gold',
}

export function remember(memories: Memory[], world: World, events: Event[]) {
  for (const e of events) {
    if (e.weight < 1 && e.type !== 'gift') continue
    const year = world.config.rules.startYear + Math.floor(e.tick / 4)
    for (const id of new Set(e.actors)) {
      const m = (memories[id] ??= { chronicle: [], ledger: {} })
      if (e.weight >= 1) push(m.chronicle, `${year}: ${e.text}`, keep.chronicle)
    }
    const [from, to] = e.actors
    if (from === undefined || to === undefined || from === to) continue
    const m = (memories[to] ??= { chronicle: [], ledger: {} })
    const grudge = grudges[e.type]
    const debt = debts[e.type]
    if (grudge) push(entry(m, from).grudges, `${grudge} in ${year}`, keep.ledger)
    if (debt) push(entry(m, from).debts, `${debt} in ${year}`, keep.ledger)
    if (e.type === 'treaty' && e.data?.treaty === 'alliance') push(entry(m, from).debts, `allied with you in ${year}`, keep.ledger)
  }
}
