import { useMemo, useState } from 'react'
import { type Metric, metrics, seriesOf } from '../store/chronicle.ts'
import { LineChart } from './Chart.tsx'
import { num, pct, yearOf } from './format.ts'
import type { Past } from './History.tsx'
import { Choice, Swatch } from './parts.tsx'

export function Charts({ past }: { past: Past }) {
  const [metric, setMetric] = useState<Metric>('provinces')
  const { world, shots, tick, civ } = past
  const colours = useMemo(() => world.civs.map((c) => c.colour), [world])
  const series = useMemo(() => seriesOf(shots, colours, metric), [shots, colours, metric])
  const shot = shots.find((s) => s.tick === tick) ?? shots[shots.length - 1]
  const rows = [...shot.civs].sort((a, b) => b[metric] - a[metric])
  const sum = rows.reduce((total, c) => total + c[metric], 0)

  return (
    <div className="px-3 py-2">
      <Choice
        options={(Object.keys(metrics) as Metric[]).map((id) => ({ id, label: metrics[id] }))}
        value={metric}
        onChange={setMetric}
      />
      <div className="mt-3">
        <LineChart
          series={series}
          from={shots[0].tick}
          to={shots[shots.length - 1].tick}
          cursor={tick}
          chosen={civ}
          height={220}
          year={(t) => yearOf(world, t)}
          format={num}
          onPick={(t) => past.goTo(t)}
        />
      </div>
      <table className="mt-3 w-full tabular-nums">
        <thead>
          <tr className="text-left text-[10px] tracking-wider text-ink/60 uppercase">
            <th className="font-normal">Year {yearOf(world, shot.tick)}</th>
            <th className="text-right font-normal">{metrics[metric]}</th>
            <th className="w-12 text-right font-normal">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr
              key={c.id}
              onClick={() => past.setCiv(c.id === civ ? -1 : c.id)}
              className={`cursor-pointer hover:bg-ink/5 ${c.id === civ ? 'bg-ink/10' : ''}`}
            >
              <td className="truncate py-px">
                <Swatch colour={world.civs[c.id].colour} />
                {world.civs[c.id].name}
              </td>
              <td className="text-right">{num(c[metric])}</td>
              <td className="text-right text-ink/60">{sum > 0 ? pct(c[metric] / sum) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
