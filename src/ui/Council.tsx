import { treatyNames } from '../engine/systems/diplomacy.ts'
import type { Action, Civ, Decision, World } from '../engine/types.ts'
import { connections, useAi } from '../store/ai.ts'
import { useSim } from '../store/sim.ts'
import { title, yearOf } from './format.ts'
import { Heading, Row } from './parts.tsx'

function describe(world: World, a: Action): string {
  const name = (id: number) => world.civs[id]?.name ?? `realm ${id}`
  const place = (id: number) => world.map.cells[id]?.name ?? `province ${id}`
  switch (a.type) {
    case 'declare_war':
      return `Declare war on ${name(a.target)}`
    case 'propose_treaty':
      return `Offer ${name(a.target)} a ${treatyNames[a.treaty] ?? a.treaty}${a.against !== undefined && a.against >= 0 ? ` against ${name(a.against)}` : ''}`
    case 'respond_proposal':
      return `${a.accept ? 'Accept' : 'Refuse'} proposal ${a.proposal}`
    case 'break_treaty':
      return `Break the ${treatyNames[a.treaty] ?? a.treaty} with ${name(a.target)}`
    case 'sue_for_peace':
      return `Sue ${name(a.target)} for peace`
    case 'demand_tribute':
      return `Demand tribute from ${name(a.target)}`
    case 'send_gift':
      return `Send ${Math.round(a.amount)} gold to ${name(a.target)}`
    case 'focus_research':
      return `Focus research on ${a.branch}`
    case 'set_tax':
      return `Set tax to ${Math.round(a.rate * 100)}%`
    case 'move_capital':
      return `Move the capital to ${place(a.province)}`
    case 'start_nuclear_programme':
      return 'Begin a nuclear programme'
    case 'set_nuclear_doctrine':
      return `Adopt the doctrine ${title(a.doctrine)}`
    case 'nuclear_strike':
      return `Strike ${place(a.province)} with a nuclear weapon`
  }
}

function Sitting({ world, tick, d }: { world: World; tick: number; d: Decision }) {
  if (d.regent) {
    return (
      <div className="border-b border-ink/15 py-1.5">
        <p className="text-ink/60">
          {yearOf(world, tick)}: {d.note ?? 'The regent ruled.'}
        </p>
      </div>
    )
  }
  return (
    <div className="border-b border-ink/15 py-1.5">
      <p className="font-serif text-sm">Council of {yearOf(world, tick)}</p>
      {d.rationale && <p className="mt-0.5 leading-snug">{d.rationale}</p>}
      {d.goals?.length ? <p className="mt-1 text-ink/70">Goals: {d.goals.join('; ')}</p> : null}
      {d.actions?.length ? (
        <ul className="mt-1 list-inside list-disc">
          {d.actions.map((a, i) => (
            <li key={i}>{describe(world, a)}</li>
          ))}
        </ul>
      ) : null}
      {d.message && <p className="mt-1 border-l-2 border-ink/40 pl-2 font-serif italic">“{d.message}”</p>}
      {d.note && <p className="mt-1 text-[10px] text-ink/50">{d.note}</p>}
    </div>
  )
}

export function Council({ world, civ }: { world: World; civ: Civ }) {
  const busy = useAi((s) => s.busy.includes(civ.id))
  const { log } = useSim.getState()
  const sittings = []
  for (let i = log.length - 1; i >= 0 && sittings.length < 12; i--) {
    const e = log[i]
    if (e.civ === civ.id && e.decision) sittings.push(e)
  }
  const ruler = connections.find((c) => c.id === civ.ai)?.label ?? title(civ.ai)
  return (
    <>
      <Heading>Throne</Heading>
      <Row label="Ruled by">{ruler}</Row>
      <Row label="Next council">
        {!civ.alive ? 'none' : busy ? 'sitting now' : civ.council.asked ? 'waiting its turn' : yearOf(world, civ.council.next)}
      </Row>
      {civ.policy.goals.length > 0 && <Row label="Goals">{civ.policy.goals.join('; ')}</Row>}
      <Heading>Past councils</Heading>
      {sittings.length === 0 && <p className="text-ink/60">No council has met under a model yet.</p>}
      {sittings.map((e, i) => (
        <Sitting key={i} world={world} tick={e.tick} d={e.decision!} />
      ))}
    </>
  )
}
