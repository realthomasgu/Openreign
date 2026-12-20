import { useState } from 'react'
import { type Member, type WarRecord, verdict } from '../store/chronicle.ts'
import { EventRow } from './Chronicle.tsx'
import { num, title, yearOf } from './format.ts'
import type { Past } from './History.tsx'
import { Heading, Row, Swatch } from './parts.tsx'

const chip = 'border border-ink/30 px-1.5 hover:bg-ink/10 disabled:opacity-40'
const on = 'border-ink bg-ink text-paper hover:bg-ink'

function Side({ past, war, label, members }: { past: Past; war: WarRecord; label: string; members: Member[] }) {
  const { world } = past
  return (
    <div className="min-w-0 flex-1">
      <div className="text-[10px] tracking-wider text-ink/60 uppercase">{label}</div>
      <ul>
        {members.map((m) => (
          <li key={m.civ} className="py-px">
            <button
              type="button"
              onClick={() => past.openCiv(m.civ)}
              className="underline decoration-ink/30 hover:decoration-ink"
            >
              <Swatch colour={world.civs[m.civ].colour} />
              {world.civs[m.civ].name}
            </button>
            {(m.joined > war.start || m.left >= 0) && (
              <span className="ml-1 text-ink/60">
                {m.joined > war.start ? `joined ${yearOf(world, m.joined)}` : ''}
                {m.joined > war.start && m.left >= 0 ? ', ' : ''}
                {m.left >= 0 ? `left ${yearOf(world, m.left)}` : ''}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function WarPage({ past, war }: { past: Past; war: WarRecord }) {
  const { world } = past
  const years = yearOf(world, war.end < 0 ? world.tick : war.end) - yearOf(world, war.start)
  const men = war.battles.reduce((sum, e) => sum + Number(e.data?.men ?? 0), 0)
  const lead = Math.abs(war.score)
  const fights = [...war.battles, ...war.sieges, ...war.strikes].sort((a, b) => a.tick - b.tick)
  return (
    <div className="px-3 pt-2 pb-3">
      <button type="button" onClick={() => past.openWar(-1)} className="text-ink/60 hover:text-ink">
        All wars
      </button>
      <h2 className="mt-1 font-serif text-xl leading-tight">{war.name}</h2>
      <p className="text-ink/70">
        Years {yearOf(world, war.start)} to {war.end < 0 ? 'now' : yearOf(world, war.end)} · {years}{' '}
        {years === 1 ? 'year' : 'years'} · {title(war.cause)}
      </p>
      {war.outcome && <p className="mt-1 font-serif text-sm">{war.outcome}.</p>}
      <div className="mt-2 flex gap-3">
        <Side past={past} war={war} label="Attackers" members={war.attackers} />
        <Side past={past} war={war} label="Defenders" members={war.defenders} />
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="w-16 text-ink/60">Attackers</span>
        <span className="relative h-2 flex-1 bg-ink/10">
          <span className="absolute inset-y-0 left-1/2 w-px bg-ink/50" />
          <span
            className="absolute inset-y-0 bg-ink/70"
            style={war.score >= 0 ? { right: '50%', width: `${lead / 2}%` } : { left: '50%', width: `${lead / 2}%` }}
          />
        </span>
        <span className="w-16 text-right text-ink/60">Defenders</span>
      </div>
      <p className="mt-0.5 text-center text-ink/60">
        {verdict(war)}
        {lead >= 1 ? `, war score ${lead}` : ''}
      </p>

      <Heading>Fighting</Heading>
      <Row label="Battles">{war.battles.length}</Row>
      <Row label="Men in the field">{num(men)}</Row>
      <Row label="Provinces taken">{war.sieges.length}</Row>
      {war.strikes.length > 0 && <Row label="Nuclear strikes">{war.strikes.length}</Row>}
      <ol className="-mx-3 mt-1">
        {fights.map((e, i) => (
          <EventRow key={i} past={past} e={e} />
        ))}
      </ol>
      {fights.length === 0 && <p className="text-ink/60">No battles of note.</p>}
    </div>
  )
}

export function Wars({ past }: { past: Past }) {
  const [mine, setMine] = useState(false)
  const { world, civ } = past
  const open = past.wars.find((w) => w.id === past.war)
  if (open) return <WarPage past={past} war={open} />
  const rows = past.wars
    .filter((w) => !mine || civ < 0 || [...w.attackers, ...w.defenders].some((m) => m.civ === civ))
    .reverse()
  return (
    <div className="pb-3">
      <div className="flex items-center gap-2 border-b border-ink/30 px-3 py-1.5">
        <span className="text-ink/60">{rows.length} wars, latest first</span>
        <button
          type="button"
          onClick={() => setMine(!mine)}
          disabled={civ < 0}
          className={`ml-auto ${chip} ${mine && civ >= 0 ? on : ''}`}
        >
          {civ >= 0 ? world.civs[civ].name : 'Pick a realm'}
        </button>
      </div>
      <table className="w-full tabular-nums">
        <tbody>
          {rows.map((w) => (
            <tr
              key={w.id}
              onClick={() => {
                past.openWar(w.id)
                past.goTo(w.start, w.battles[0]?.province ?? -1)
              }}
              className="cursor-pointer hover:bg-ink/5"
            >
              <td className="w-10 py-px pr-2 pl-3 text-right text-ink/50">{yearOf(world, w.start)}</td>
              <td className="max-w-0 truncate">
                <Swatch colour={world.civs[w.attackers[0].civ].colour} />
                {w.name}
              </td>
              <td className="w-8 text-right text-ink/60" title="Battles">
                {w.battles.length}
              </td>
              <td className={`w-28 pr-3 text-right ${w.end < 0 ? '' : 'text-ink/60'}`}>{verdict(w)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="px-3 py-2 text-ink/60">No wars yet.</p>}
    </div>
  )
}
