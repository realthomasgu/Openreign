import { type FormEvent, useState } from 'react'
import { mapModes } from '../render/modes.ts'
import { paces, setMode, setPace, togglePause, useSim } from '../store/sim.ts'
import { AiChip } from './AiPanel.tsx'
import { seasonOf, yearOf } from './format.ts'

const tab = 'border-l border-ink/30 px-2 py-1 first:border-l-0 hover:bg-ink/10 disabled:opacity-40'
const on = 'bg-ink text-paper hover:bg-ink'

function Clock() {
  const world = useSim((s) => s.world)
  const done = useSim((s) => s.done)
  if (!world) return <div className="w-40 text-ink/60">Drawing the map</div>
  return (
    <div className="flex w-40 items-baseline gap-2">
      <span className="font-serif text-lg leading-none tabular-nums">Year {yearOf(world)}</span>
      <span className="text-ink/60">{done ? 'Ended' : seasonOf(world.tick)}</span>
    </div>
  )
}

export function TopBar({ onSeed }: { onSeed: (seed: string) => void }) {
  const rate = useSim((s) => s.rate)
  const paused = useSim((s) => s.paused)
  const mode = useSim((s) => s.mode)
  const done = useSim((s) => s.done)
  const winter = useSim((s) => (s.world?.winter ?? 0) > 0)
  const seed = useSim((s) => s.world?.config.seed ?? '')
  const [draft, setDraft] = useState<string | null>(null)

  function submit(e: FormEvent) {
    e.preventDefault()
    const next = (draft ?? seed).trim()
    if (next) onSeed(next)
    setDraft(null)
  }

  return (
    <header className="flex h-10 shrink-0 items-center gap-4 border-b border-ink/40 px-3 text-xs">
      <h1 className="font-serif text-lg tracking-wide">Openreign</h1>
      <Clock />
      <div className="flex border border-ink/40">
        <button type="button" onClick={togglePause} disabled={done} className={`${tab} w-16 ${paused ? on : ''}`}>
          {paused ? 'Resume' : 'Pause'}
        </button>
        {paces.map((p) => (
          <button
            key={p.rate}
            type="button"
            onClick={() => setPace(p.rate)}
            disabled={done}
            className={`${tab} ${!paused && rate === p.rate ? on : ''}`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="flex border border-ink/40">
        {mapModes.map((m, i) => (
          <button
            key={m.id}
            type="button"
            title={`Key ${i + 1}`}
            onClick={() => setMode(m.id)}
            className={`${tab} ${mode === m.id ? on : ''}`}
          >
            {m.label}
          </button>
        ))}
      </div>
      {winter && <span className="border border-alarm px-1.5 py-0.5 text-alarm">Nuclear winter</span>}
      <div className="ml-auto">
        <AiChip />
      </div>
      <form onSubmit={submit} className="flex gap-1.5">
        <label className="flex w-40 items-center gap-1.5 border border-ink/40 px-2">
          <span className="text-[10px] tracking-wider text-ink/60 uppercase">Seed</span>
          <input
            value={draft ?? seed}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent py-1 outline-none"
          />
        </label>
        <button type="submit" className="border border-ink/40 px-2 hover:bg-ink hover:text-paper">
          New world
        </button>
      </form>
    </header>
  )
}
