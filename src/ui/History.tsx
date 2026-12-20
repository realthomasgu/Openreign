import { useEffect, useMemo, useState } from 'react'
import { type Reign, type Snapshot, snapshot } from '../engine/history.ts'
import type { Event, World } from '../engine/types.ts'
import { type WarRecord, warRecords, worldAt } from '../store/chronicle.ts'
import { useSim } from '../store/sim.ts'
import { Charts } from './Charts.tsx'
import { Search, Timeline } from './Chronicle.tsx'
import { yearOf } from './format.ts'
import { type Focus, HistoryMap } from './HistoryMap.tsx'
import { Realms } from './RealmPages.tsx'
import { Wars } from './WarPages.tsx'

// what each tab gets
export type Past = {
  world: World
  events: Event[]
  shots: Snapshot[]
  reigns: Reign[]
  wars: WarRecord[]
  // the scrubber's tick
  tick: number
  civ: number
  war: number
  setCiv: (civ: number) => void
  openCiv: (civ: number) => void
  openWar: (war: number) => void
  goTo: (tick: number, cell?: number) => void
}

const tabs = { Timeline, Realms, Wars, Charts, Search }
type Tab = keyof typeof tabs

const button = 'border-l border-ink/30 px-2 py-1 first:border-l-0 hover:bg-ink/10'
const on = 'bg-ink text-paper hover:bg-ink'

function Strip({ past, onPick }: { past: Past; onPick: (tick: number) => void }) {
  const { world, events, shots } = past
  const end = Math.max(1, shots[shots.length - 1].tick)
  const marks = useMemo(() => events.filter((e) => e.weight >= 3), [events])
  return (
    <svg
      viewBox={`0 0 ${end} 10`}
      preserveAspectRatio="none"
      className="block h-3 w-full cursor-pointer"
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        onPick(((e.clientX - box.left) / box.width) * end)
      }}
    >
      {marks.map((e, i) => (
        <line
          key={i}
          x1={e.tick}
          x2={e.tick}
          y1={e.type.startsWith('nuclear') ? 0 : 4}
          y2={10}
          stroke={e.type.startsWith('nuclear') ? '#a8322a' : (world.civs[e.actors[0]]?.colour ?? '#2a2620')}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  )
}

export function History({ onClose }: { onClose: () => void }) {
  const world = useSim((s) => s.world)!
  const { events, snapshots, reigns } = useSim.getState()
  const shots = useMemo(() => {
    const last = snapshots[snapshots.length - 1]
    return last && last.tick >= world.tick ? snapshots : [...snapshots, snapshot(world)]
  }, [world, snapshots])
  const wars = useMemo(() => warRecords(events, world), [events, world])
  const [at, setAt] = useState(shots.length - 1)
  const [tab, setTab] = useState<Tab>('Timeline')
  const [civ, setCiv] = useState(useSim.getState().civ)
  const [war, setWar] = useState(-1)
  const [focus, setFocus] = useState<Focus | null>(null)
  const [playing, setPlaying] = useState(false)

  const shot = shots[Math.min(at, shots.length - 1)]
  const past = useMemo(() => worldAt(world, shot, events), [world, shot, events])

  useEffect(() => {
    if (!playing || at >= shots.length - 1) return
    const timer = setTimeout(() => {
      if (at + 2 >= shots.length) setPlaying(false)
      setAt(at + 1)
    }, 220)
    return () => clearTimeout(timer)
  }, [playing, at, shots.length])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
      else if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return
      else if (e.key === 'h' || e.key === 'H') onClose()
      else if (e.key === 'ArrowLeft') setAt((i) => Math.max(0, i - 1))
      else if (e.key === 'ArrowRight') setAt((i) => Math.min(shots.length - 1, i + 1))
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, shots.length])

  function goTo(tick: number, cell = -1) {
    const i = shots.findIndex((s) => s.tick >= tick)
    setAt(i < 0 ? shots.length - 1 : i)
    setPlaying(false)
    if (cell >= 0) setFocus({ cell, n: (focus?.n ?? 0) + 1 })
  }

  const props: Past = {
    world,
    events,
    shots,
    reigns,
    wars,
    tick: shot.tick,
    civ,
    war,
    setCiv,
    openCiv(id) {
      setCiv(id)
      setTab('Realms')
    },
    openWar(id) {
      setWar(id)
      setTab('Wars')
    },
    goTo,
  }
  const Body = tabs[tab]

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-10 shrink-0 items-center gap-4 border-b border-ink/40 px-3 text-xs">
        <h1 className="hidden font-serif text-lg tracking-wide sm:block">Openreign</h1>
        <span className="font-serif text-lg leading-none whitespace-nowrap tabular-nums">History to year {yearOf(world)}</span>
        <span className="hidden text-ink/60 md:inline">
          {shots.length} records · {events.length.toLocaleString('en')} events · {wars.length} wars
        </span>
        <button
          type="button"
          onClick={onClose}
          title="Esc"
          className="ml-auto border border-ink/40 px-2 py-1 whitespace-nowrap hover:bg-ink hover:text-paper"
        >
          Back<span className="hidden sm:inline"> to the world</span>
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <HistoryMap world={past} civ={civ} focus={focus} onPick={(id) => id >= 0 && props.openCiv(id)} />
            <div className="pointer-events-none absolute top-2 left-2 border border-ink/40 bg-paper/90 px-2 py-1">
              <div className="font-serif text-2xl leading-none tabular-nums">Year {yearOf(world, shot.tick)}</div>
              <div className="mt-0.5 text-[11px] text-ink/60">{shot.civs.length} realms</div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3 border-t border-ink/40 px-3 py-2 text-xs">
            <button
              type="button"
              onClick={() => {
                if (!playing && at >= shots.length - 1) setAt(0)
                setPlaying(!playing)
              }}
              className="w-14 border border-ink/40 px-2 py-1 hover:bg-ink/10"
            >
              {playing ? 'Stop' : 'Play'}
            </button>
            <div className="min-w-0 flex-1">
              <Strip past={props} onPick={(t) => goTo(t)} />
              <input
                type="range"
                min={0}
                max={shots.length - 1}
                value={at}
                onChange={(e) => {
                  setAt(Number(e.target.value))
                  setPlaying(false)
                }}
                aria-label="Year"
                className="block w-full"
              />
            </div>
            <span className="hidden w-24 text-right text-ink/60 tabular-nums sm:block">
              {yearOf(world, shots[0].tick)} to {yearOf(world)}
            </span>
          </div>
        </div>
        <aside className="flex h-[50%] shrink-0 flex-col border-t border-ink/40 text-xs md:h-auto md:w-[440px] md:border-t-0 md:border-l">
          <nav className="flex border-b border-ink/40">
            {(Object.keys(tabs) as Tab[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  if (t === tab && t === 'Wars') setWar(-1)
                  if (t === tab && t === 'Realms') setCiv(-1)
                  setTab(t)
                }}
                className={`flex-1 ${button} ${tab === t ? on : ''}`}
              >
                {t}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <Body past={props} />
          </div>
        </aside>
      </div>
    </div>
  )
}
