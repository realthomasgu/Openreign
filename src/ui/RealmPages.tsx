import { useMemo } from 'react'
import type { CivRecord } from '../engine/history.ts'
import { reignsOf, resultFor, seriesOf } from '../store/chronicle.ts'
import { LineChart } from './Chart.tsx'
import { EventRow } from './Chronicle.tsx'
import { num, title, yearOf } from './format.ts'
import type { Past } from './History.tsx'
import { Heading, Row, Swatch } from './parts.tsx'

type Peak = { value: number; tick: number }

function peakOf(past: Past, civ: number, key: keyof CivRecord): Peak {
  let best: Peak = { value: 0, tick: -1 }
  for (const shot of past.shots) {
    const c = shot.civs.find((r) => r.id === civ)
    if (c && c[key] > best.value) best = { value: c[key], tick: shot.tick }
  }
  return best
}

function Link({ past, civ }: { past: Past; civ: number }) {
  const c = past.world.civs[civ]
  return (
    <button type="button" onClick={() => past.openCiv(civ)} className="underline decoration-ink/30 hover:decoration-ink">
      <Swatch colour={c.colour} />
      {c.name}
    </button>
  )
}

function span(past: Past, from: number, to: number): string {
  const { world } = past
  return `${yearOf(world, from)} to ${to < 0 ? 'now' : yearOf(world, to)}`
}

function RealmList({ past }: { past: Past }) {
  const { world } = past
  const peaks = useMemo(() => {
    const best = new Map<number, number>()
    for (const shot of past.shots) for (const c of shot.civs) best.set(c.id, Math.max(best.get(c.id) ?? 0, c.provinces))
    return best
  }, [past.shots])
  const civs = [...world.civs].sort((a, b) => (peaks.get(b.id) ?? 0) - (peaks.get(a.id) ?? 0))
  return (
    <table className="w-full tabular-nums">
      <thead>
        <tr className="text-left text-[10px] tracking-wider text-ink/60 uppercase">
          <th className="py-1 pl-3 font-normal">{civs.length} realms</th>
          <th className="font-normal">Years</th>
          <th className="pr-3 text-right font-normal">Peak land</th>
        </tr>
      </thead>
      <tbody>
        {civs.map((c) => (
          <tr
            key={c.id}
            onClick={() => past.openCiv(c.id)}
            className={`cursor-pointer hover:bg-ink/5 ${c.alive ? '' : 'text-ink/60'}`}
          >
            <td className="truncate py-px pl-3">
              <Swatch colour={c.colour} />
              {c.name}
            </td>
            <td>{span(past, c.founded, c.alive ? -1 : c.fell)}</td>
            <td className="pr-3 text-right">{peaks.get(c.id) ?? 0}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Biography({ past, id }: { past: Past; id: number }) {
  const { world } = past
  const civ = world.civs[id]
  const end = civ.alive ? -1 : civ.fell
  const age = yearOf(world, civ.alive ? world.tick : civ.fell) - yearOf(world, civ.founded)
  const heirs = world.civs.filter((c) => c.parent === id)
  const reigns = reignsOf(past.reigns, id)
  const wars = past.wars.filter((w) => [...w.attackers, ...w.defenders].some((m) => m.civ === id))
  const results = wars.map((w) => resultFor(w, id))
  const land = peakOf(past, id, 'provinces')
  const people = peakOf(past, id, 'population')
  const series = useMemo(
    () => seriesOf(past.shots, world.civs.map((c) => c.colour), 'provinces', id),
    [past.shots, world, id],
  )
  const record = past.events.filter((e) => e.weight >= 2 && e.actors.includes(id))
  const year = (t: number) => yearOf(world, t)

  return (
    <div className="px-3 pt-2 pb-3">
      <button type="button" onClick={() => past.setCiv(-1)} className="text-ink/60 hover:text-ink">
        All realms
      </button>
      <h2 className="mt-1 font-serif text-xl leading-tight">
        <Swatch colour={civ.colour} />
        {civ.name}
      </h2>
      <p className="text-ink/70">
        {title(civ.government)} · years {span(past, civ.founded, end)} · {age} years{civ.alive ? '' : ', fallen'}
      </p>
      {civ.parent >= 0 && (
        <p className="mt-1">
          Broke away from <Link past={past} civ={civ.parent} />.
        </p>
      )}
      {heirs.length > 0 && (
        <p className="mt-1">
          Gave rise to{' '}
          {heirs.map((h, i) => (
            <span key={h.id}>
              {i > 0 && ', '}
              <Link past={past} civ={h.id} />
            </span>
          ))}
          .
        </p>
      )}

      <Heading>Land held</Heading>
      {series[0] ? (
        <LineChart
          series={series}
          from={past.shots[0].tick}
          to={past.shots[past.shots.length - 1].tick}
          cursor={past.tick}
          chosen={id}
          height={90}
          year={year}
          format={(v) => `${num(v)} provinces`}
          onPick={(t) => past.goTo(t)}
        />
      ) : (
        <p className="text-ink/60">Rose and fell between two records.</p>
      )}
      <Row label="Largest">
        {land.tick < 0 ? '–' : `${land.value} provinces in ${year(land.tick)}`}
      </Row>
      <Row label="Most people">{people.tick < 0 ? '–' : `${num(people.value)} in ${year(people.tick)}`}</Row>
      <Row label="Wars">
        {wars.length} fought · {results.filter((r) => r === 'Won').length} won · {results.filter((r) => r === 'Lost').length}{' '}
        lost
      </Row>
      <Row label="Techs">{civ.techs.length}</Row>

      <Heading>Rulers ({reigns.length})</Heading>
      <ol>
        {reigns.map((r, i) => {
          const until = reigns[i + 1]?.since ?? end
          return (
            <li key={`${r.since}-${r.name}`} className="flex gap-2 py-px">
              <span className="w-24 shrink-0 text-ink/50 tabular-nums">{span(past, r.since, until)}</span>
              <span className="font-serif">{r.name}</span>
              <span className="min-w-0 truncate text-ink/60">{r.traits.join(', ')}</span>
            </li>
          )
        })}
      </ol>

      {wars.length > 0 && <Heading>Wars</Heading>}
      <ol>
        {wars.map((w, i) => (
          <li key={w.id}>
            <button
              type="button"
              onClick={() => past.openWar(w.id)}
              className="flex w-full gap-2 py-px text-left hover:bg-ink/5"
            >
              <span className="w-10 shrink-0 text-right text-ink/50 tabular-nums">{year(w.start)}</span>
              <span className="min-w-0 flex-1 truncate">{w.name}</span>
              <span className={results[i] === 'Lost' ? 'text-alarm' : 'text-ink/60'}>{results[i]}</span>
            </button>
          </li>
        ))}
      </ol>

      {record.length > 0 && <Heading>Chronicle</Heading>}
      <ol className="-mx-3">
        {record.map((e, i) => (
          <EventRow key={i} past={past} e={e} />
        ))}
      </ol>
    </div>
  )
}

export function Realms({ past }: { past: Past }) {
  return past.civ >= 0 ? <Biography past={past} id={past.civ} /> : <RealmList past={past} />
}
