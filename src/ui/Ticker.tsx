import { useState } from 'react'
import type { Event, EventType } from '../engine/types.ts'
import { lookAt, select, useSim } from '../store/sim.ts'
import { yearOf } from './format.ts'

const groups: Record<string, EventType[]> = {
  War: [
    'war',
    'peace',
    'battle',
    'siege',
    'conquest',
    'fall',
    'air',
    'nuclear_test',
    'nuclear_strike',
    'nuclear_winter',
  ],
  Diplomacy: ['treaty', 'betrayal', 'tribute', 'gift'],
  Realm: ['revolt', 'secession', 'collapse', 'civil_war', 'ruler', 'coup', 'reform', 'capital', 'colony', 'dropped'],
  World: ['plague', 'drought', 'flood', 'earthquake', 'golden_age', 'prophet', 'discovery', 'tech', 'era'],
}
const names = Object.keys(groups)
const groupOf = new Map(names.flatMap((name) => groups[name].map((type) => [type, name] as const)))
const shown = 80

const chip = 'border border-ink/30 px-1.5 hover:bg-ink/10'
const on = 'border-ink bg-ink text-paper hover:bg-ink'

export function Ticker() {
  const world = useSim((s) => s.world)
  const chosen = useSim((s) => s.civ)
  const [hidden, setHidden] = useState<string[]>([])
  const [minor, setMinor] = useState(false)
  const [mine, setMine] = useState(false)
  if (!world) return <section className="h-36 shrink-0 border-t border-ink/40" />

  const { events } = useSim.getState()
  const rows: Event[] = []
  for (let i = events.length - 1; i >= 0 && rows.length < shown; i--) {
    const e = events[i]
    if (e.weight < (minor ? 0 : 1) || hidden.includes(groupOf.get(e.type)!)) continue
    if (mine && chosen >= 0 && !e.actors.includes(chosen)) continue
    rows.push(e)
  }

  function open(e: Event) {
    const civ = e.actors[0] ?? -1
    if (civ >= 0) select(civ)
    if (e.province >= 0) lookAt({ kind: 'cell', id: e.province })
    else if (civ >= 0 && world!.civs[civ].alive) lookAt({ kind: 'civ', id: civ })
  }

  return (
    <section className="flex h-36 shrink-0 flex-col border-t border-ink/40 text-xs">
      <div className="flex items-center gap-1 border-b border-ink/30 px-2 py-1 text-[11px]">
        <span className="mr-1 text-[10px] tracking-wider text-ink/60 uppercase">Events</span>
        {names.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => setHidden(hidden.includes(name) ? hidden.filter((h) => h !== name) : [...hidden, name])}
            className={`${chip} ${hidden.includes(name) ? '' : on}`}
          >
            {name}
          </button>
        ))}
        <button type="button" onClick={() => setMinor(!minor)} className={`ml-2 ${chip} ${minor ? on : ''}`}>
          Minor
        </button>
        <button
          type="button"
          onClick={() => setMine(!mine)}
          disabled={chosen < 0}
          className={`${chip} disabled:opacity-40 ${mine && chosen >= 0 ? on : ''}`}
        >
          Selected realm
        </button>
      </div>
      <ol className="min-h-0 flex-1 overflow-y-auto">
        {rows.map((e, i) => (
          <li key={`${e.tick}-${i}-${e.text}`}>
            <button
              type="button"
              onClick={() => open(e)}
              className="flex w-full gap-2 px-2 py-px text-left hover:bg-ink/5"
            >
              <span className="w-10 shrink-0 text-right text-ink/50 tabular-nums">{yearOf(world, e.tick)}</span>
              <span
                className="mt-1 size-2 shrink-0"
                style={{ background: world.civs[e.actors[0]]?.colour ?? 'transparent' }}
              />
              <span className={e.weight >= 3 ? 'font-semibold' : e.weight === 2 ? '' : 'text-ink/70'}>{e.text}</span>
            </button>
          </li>
        ))}
        {rows.length === 0 && <li className="px-2 py-1 text-ink/50">No events yet.</li>}
      </ol>
    </section>
  )
}
