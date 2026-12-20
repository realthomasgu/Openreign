import type { MouseEvent } from 'react'
import type { Series } from '../store/chronicle.ts'

const width = 1000

export function LineChart({
  series,
  from,
  to,
  cursor,
  chosen,
  height,
  year,
  format,
  onPick,
}: {
  series: Series[]
  from: number
  to: number
  cursor: number
  chosen: number
  height: number
  year: (tick: number) => number
  format: (value: number) => string
  onPick: (tick: number) => void
}) {
  const top = Math.max(1, ...series.flatMap((s) => s.points.map((p) => p[1])))
  const span = Math.max(1, to - from)
  const x = (tick: number) => ((tick - from) / span) * width
  const y = (value: number) => height - (value / top) * (height - 4)

  function pick(e: MouseEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    onPick(from + ((e.clientX - box.left) / box.width) * span)
  }

  // the chosen line goes last so it sits on top
  const order = [...series].sort((a, b) => Number(a.id === chosen) - Number(b.id === chosen))
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="block w-full cursor-crosshair border-b border-l border-ink/40"
        style={{ height }}
        onClick={pick}
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={0} x2={width} y1={y(top * f)} y2={y(top * f)} stroke="currentColor" opacity={0.08} />
        ))}
        {order.map((s) => (
          <polyline
            key={s.id}
            points={s.points.map(([t, v]) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}
            fill="none"
            stroke={s.colour}
            strokeWidth={s.id === chosen ? 2.5 : 1.25}
            opacity={chosen >= 0 && s.id !== chosen ? 0.35 : 0.9}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <line x1={x(cursor)} x2={x(cursor)} y1={0} y2={height} stroke="currentColor" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="pointer-events-none absolute top-0 left-1 text-[10px] text-ink/60 tabular-nums">
        {format(top)}
      </span>
      <div className="flex justify-between text-[10px] text-ink/60 tabular-nums">
        <span>Year {year(from)}</span>
        <span>Year {year(to)}</span>
      </div>
    </div>
  )
}
