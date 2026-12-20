import { useEffect, useState } from 'react'
import { type Save, getSave } from '../store/saves.ts'
import { adoptDemo, autosaveId, playRun, useSim } from '../store/sim.ts'
import { yearOf } from './format.ts'
import { MapCanvas } from './MapCanvas.tsx'
import { WorldsPanel } from './Worlds.tsx'

export type Go = 'world' | 'wizard' | 'settings' | 'about'

const item = 'block w-full border-b border-ink/25 py-2 text-left font-serif text-xl hover:bg-ink/5 disabled:opacity-40'

function Caption({ onWatch }: { onWatch: () => void }) {
  const world = useSim((s) => s.world)
  const demo = useSim((s) => s.demo)
  if (!world) return null
  const living = world.civs.filter((c) => c.alive).length
  return (
    <div className="absolute right-2 bottom-2 flex items-center gap-3 border border-ink/40 bg-paper/90 px-2 py-1 text-xs">
      <span className="tabular-nums">
        <span className="font-serif text-sm">Year {yearOf(world)}</span>
        <span className="text-ink/60">
          {' '}
          · {living} realms · seed {world.config.seed}
          {demo && ' · regents rule'}
        </span>
      </span>
      <button type="button" onClick={onWatch} className="underline">
        {demo ? 'Watch this world' : 'Back to it'}
      </button>
    </div>
  )
}

export function Home({ go }: { go: (next: Go) => void }) {
  const running = useSim((s) => s.world !== null && !s.demo)
  const [last, setLast] = useState<Save | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    getSave(autosaveId).then((save) => setLast(save ?? null), () => setLast(null))
  }, [])

  function resume() {
    if (!running && last) playRun(last, 'end')
    go('world')
  }

  function watch() {
    adoptDemo()
    go('world')
  }

  return (
    <div className="relative flex h-full flex-col md:flex-row">
      <div className="relative min-h-0 flex-1 md:order-2">
        <MapCanvas />
        <Caption onWatch={watch} />
      </div>
      <nav className="flex max-h-[60%] shrink-0 flex-col overflow-y-auto border-t border-ink/40 bg-paper px-5 py-4 md:order-1 md:max-h-none md:w-80 md:border-t-0 md:border-r md:py-8">
        <h1 className="font-serif text-4xl tracking-wide">Openreign</h1>
        <p className="mt-2 text-sm text-ink/70">
          AI rulers govern a made-up world for a thousand years. You watch the map and read the history after.
        </p>
        {loading ? (
          <div className="mt-5">
            <button type="button" onClick={() => setLoading(false)} className="mb-2 text-xs underline">
              Back to the menu
            </button>
            <WorldsPanel close={() => go('world')} inline />
          </div>
        ) : (
          <div className="mt-5 border-t border-ink/25">
            <button type="button" onClick={() => go('wizard')} className={item}>
              New world
            </button>
            <button type="button" onClick={resume} disabled={!running && !last} className={item}>
              Continue
              {(running || last) && (
                <span className="block truncate font-sans text-xs text-ink/60">
                  {running ? 'The world you left running' : last?.name}
                </span>
              )}
            </button>
            <button type="button" onClick={() => setLoading(true)} className={item}>
              Load a replay
            </button>
            <button type="button" onClick={() => go('settings')} className={item}>
              Settings
            </button>
            <button type="button" onClick={() => go('about')} className={item}>
              About
            </button>
          </div>
        )}
      </nav>
    </div>
  )
}
