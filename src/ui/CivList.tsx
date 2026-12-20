import { fighting } from '../render/modes.ts'
import { lookAt, select, useSim } from '../store/sim.ts'
import { num } from './format.ts'
import { Swatch } from './parts.tsx'

const width = 48

function Spark({ line }: { line: number[] }) {
  const top = Math.max(...line, 1)
  const points = line
    .map((v, i) => `${(width - (line.length - 1 - i)).toFixed(0)},${(13 - (v / top) * 12).toFixed(1)}`)
    .join(' ')
  return (
    <svg width={width} height="14" className="shrink-0">
      {line.length > 1 && <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1" />}
    </svg>
  )
}

// open shows the list over the map on a phone
export function CivList({ open = false, onPick }: { open?: boolean; onPick?: () => void }) {
  const world = useSim((s) => s.world)
  const trend = useSim((s) => s.trend)
  const chosen = useSim((s) => s.civ)
  if (!world) return <aside className="hidden w-64 shrink-0 border-r border-ink/40 md:block" />
  const alive = world.civs.filter((c) => c.alive).sort((a, b) => b.stats.power - a.stats.power)
  const fallen = world.civs.length - alive.length

  return (
    <aside
      className={`${open ? 'absolute inset-y-0 left-0 z-20 flex bg-paper' : 'hidden'} w-64 max-w-[85%] shrink-0 flex-col border-r border-ink/40 text-xs md:static md:flex`}
    >
      <div className="flex justify-between border-b border-ink/30 px-2 py-1 text-[10px] tracking-wider text-ink/60 uppercase">
        <span>Realms by power</span>
        <span>Prov.</span>
      </div>
      <ol className="min-h-0 flex-1 overflow-y-auto">
        {alive.map((civ) => (
          <li key={civ.id}>
            <button
              type="button"
              onClick={() => {
                select(civ.id)
                lookAt({ kind: 'civ', id: civ.id })
                onPick?.()
              }}
              className={`flex w-full items-center gap-2 border-b border-ink/10 px-2 py-1 text-left hover:bg-ink/5 ${
                chosen === civ.id ? 'bg-ink/10' : ''
              }`}
            >
              <span className="min-w-0 flex-1 truncate">
                <Swatch colour={civ.colour} />
                <span className="font-serif text-sm">{civ.name}</span>
              </span>
              {fighting(world, civ.id) && <span className="size-1.5 shrink-0 rotate-45 bg-alarm" title="At war" />}
              <Spark line={trend[civ.id] ?? []} />
              <span className="w-10 text-right text-ink/60 tabular-nums">{num(civ.stats.power)}</span>
              <span className="w-6 text-right tabular-nums">{civ.stats.provinces}</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="border-t border-ink/30 px-2 py-1 text-[11px] text-ink/60 tabular-nums">
        {alive.length} realms stand, {fallen} have fallen
      </p>
    </aside>
  )
}
