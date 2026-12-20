import { useState } from 'react'
import { mapModes } from '../render/modes.ts'
import { paces, setMode, setPace, togglePause, useSim } from '../store/sim.ts'
import { AiChip } from './AiPanel.tsx'
import { seasonOf, yearOf } from './format.ts'
import { SaveButton, WorldsMenu } from './Worlds.tsx'

const tab = 'border-l border-ink/30 px-2 py-1 first:border-l-0 hover:bg-ink/10 disabled:opacity-40'
const on = 'bg-ink text-paper hover:bg-ink'

function Clock() {
  const world = useSim((s) => s.world)
  const done = useSim((s) => s.done)
  if (!world) return <div className="w-24 text-ink/60 sm:w-40">Drawing the map</div>
  return (
    <div className="flex w-24 items-baseline gap-2 whitespace-nowrap sm:w-40">
      <span className="font-serif text-lg leading-none tabular-nums">Year {yearOf(world)}</span>
      <span className="hidden text-ink/60 sm:inline">{done ? 'Ended' : seasonOf(world.tick)}</span>
    </div>
  )
}

type Props = { onHome: () => void; onNew: () => void; onHistory: () => void }

function Tools({ onNew, onHistory }: Props) {
  return (
    <>
      <div className="lg:ml-auto">
        <AiChip />
      </div>
      <button
        type="button"
        onClick={onHistory}
        title="Key H"
        className="border border-ink/40 px-2 py-1 hover:bg-ink hover:text-paper"
      >
        History
      </button>
      <SaveButton />
      <WorldsMenu />
      <button type="button" onClick={onNew} className="border border-ink/40 px-2 py-1 hover:bg-ink hover:text-paper">
        New world
      </button>
    </>
  )
}

function Modes() {
  const mode = useSim((s) => s.mode)
  return (
    <div className="flex flex-wrap border border-ink/40">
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
  )
}

export function TopBar(props: Props) {
  const rate = useSim((s) => s.rate)
  const paused = useSim((s) => s.paused)
  const done = useSim((s) => s.done)
  const winter = useSim((s) => (s.world?.winter ?? 0) > 0)
  const [menu, setMenu] = useState(false)

  return (
    <header className="relative flex h-10 shrink-0 items-center gap-2 border-b border-ink/40 px-2 text-xs sm:gap-4 sm:px-3">
      <button type="button" onClick={props.onHome} title="Home" className="hidden font-serif text-lg tracking-wide sm:block">
        Openreign
      </button>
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
      <div className="hidden min-[1440px]:block">
        <Modes />
      </div>
      {winter && <span className="hidden border border-alarm px-1.5 py-0.5 text-alarm sm:block">Nuclear winter</span>}
      <div className="hidden items-center gap-4 whitespace-nowrap lg:ml-auto lg:flex">
        <Tools {...props} />
      </div>
      <button
        type="button"
        onClick={() => setMenu(!menu)}
        className={`ml-auto border border-ink/40 px-2 py-1 lg:order-last lg:ml-0 min-[1440px]:hidden ${menu ? 'bg-ink/10' : ''}`}
      >
        {menu ? 'Close' : 'More'}
      </button>
      {menu && (
        <div className="absolute top-full right-0 z-40 flex w-72 max-w-full flex-col items-start gap-2 border border-ink/50 bg-paper p-3 min-[1440px]:hidden">
          <button type="button" onClick={props.onHome} className="underline sm:hidden">
            Home
          </button>
          <Modes />
          <div className="flex flex-col items-start gap-2 lg:hidden">
            <Tools {...props} />
          </div>
        </div>
      )}
    </header>
  )
}
