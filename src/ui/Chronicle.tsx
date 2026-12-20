import { useDeferredValue, useState } from 'react'
import type { Event } from '../engine/types.ts'
import { groupNames, groupOf } from './events.ts'
import { yearOf } from './format.ts'
import type { Past } from './History.tsx'
import { field } from './parts.tsx'

const chip = 'border border-ink/30 px-1.5 hover:bg-ink/10 disabled:opacity-40'
const on = 'border-ink bg-ink text-paper hover:bg-ink'
const shown = 300

export function EventRow({ past, e }: { past: Past; e: Event }) {
  const { world } = past
  return (
    <li>
      <button
        type="button"
        onClick={() => past.goTo(e.tick, e.province)}
        className={`flex w-full gap-2 px-3 py-px text-left hover:bg-ink/5 ${e.tick > past.tick ? 'text-ink/45' : ''}`}
      >
        <span className="w-10 shrink-0 text-right text-ink/50 tabular-nums">{yearOf(world, e.tick)}</span>
        <span className="mt-1 size-2 shrink-0" style={{ background: world.civs[e.actors[0]]?.colour ?? 'transparent' }} />
        <span className={e.weight >= 3 ? 'font-semibold' : ''}>{e.text}</span>
      </button>
    </li>
  )
}

export function Timeline({ past }: { past: Past }) {
  const [more, setMore] = useState(false)
  const { world } = past
  const rows = past.events.filter((e) => e.weight >= (more ? 2 : 3))
  const centuries: { year: number; rows: Event[] }[] = []
  for (const e of rows) {
    const year = Math.floor(yearOf(world, e.tick) / 100) * 100
    if (centuries[centuries.length - 1]?.year !== year) centuries.push({ year, rows: [] })
    centuries[centuries.length - 1].rows.push(e)
  }
  return (
    <div className="pb-3">
      <div className="flex items-center gap-2 border-b border-ink/30 px-3 py-1.5">
        <span className="text-ink/60">{rows.length} events</span>
        <button type="button" onClick={() => setMore(!more)} className={`ml-auto ${chip} ${more ? on : ''}`}>
          Lesser events
        </button>
      </div>
      {centuries.map((c) => (
        <section key={c.year}>
          <h3 className="mt-2 px-3 font-serif text-sm">
            Years {c.year} to {c.year + 99}
          </h3>
          <ol>
            {c.rows.map((e, i) => (
              <EventRow key={i} past={past} e={e} />
            ))}
          </ol>
        </section>
      ))}
      {rows.length === 0 && <p className="px-3 py-2 text-ink/60">Nothing of note has happened yet.</p>}
    </div>
  )
}

export function Search({ past }: { past: Past }) {
  const [text, setText] = useState('')
  const [hidden, setHidden] = useState<string[]>([])
  const [mine, setMine] = useState(false)
  const [minor, setMinor] = useState(false)
  const query = useDeferredValue(text.trim().toLowerCase())
  const { civ } = past

  const found: Event[] = []
  let total = 0
  for (const e of past.events) {
    if (e.weight < (minor ? 0 : 1) || hidden.includes(groupOf.get(e.type)!)) continue
    if (mine && civ >= 0 && !e.actors.includes(civ)) continue
    if (query && !e.text.toLowerCase().includes(query)) continue
    if (++total <= shown) found.push(e)
  }

  return (
    <div className="pb-3">
      <div className="border-b border-ink/30 px-3 py-2">
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search the record: a place, a realm, plague"
          className={field}
          autoFocus
        />
        <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px]">
          {groupNames.map((name) => (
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
            disabled={civ < 0}
            className={`${chip} ${mine && civ >= 0 ? on : ''}`}
          >
            {civ >= 0 ? past.world.civs[civ].name : 'Pick a realm'}
          </button>
        </div>
        <div className="mt-1.5 text-ink/60 tabular-nums">
          {total.toLocaleString('en')} {total === 1 ? 'match' : 'matches'}
          {total > shown ? `, first ${shown} shown` : ''}
        </div>
      </div>
      <ol className="pt-1">
        {found.map((e, i) => (
          <EventRow key={i} past={past} e={e} />
        ))}
      </ol>
    </div>
  )
}
