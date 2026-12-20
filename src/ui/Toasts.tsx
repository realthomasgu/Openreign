import { useEffect } from 'react'
import { type Toast, dismiss, lookAt, useSim } from '../store/sim.ts'
import { yearOf } from './format.ts'

function Notice({ toast }: { toast: Toast }) {
  const { event, id } = toast
  const world = useSim.getState().world!
  useEffect(() => {
    const timer = setTimeout(() => dismiss(id), 7000)
    return () => clearTimeout(timer)
  }, [id])
  const grave = event.type.startsWith('nuclear')
  return (
    <button
      type="button"
      onClick={() => {
        if (event.province >= 0) lookAt({ kind: 'cell', id: event.province })
        dismiss(id)
      }}
      className={`block w-full border bg-paper px-3 py-1.5 text-left ${
        grave ? 'border-alarm border-l-4' : 'border-ink/60 border-l-4 border-l-ink'
      }`}
    >
      <span className="mr-2 text-[11px] text-ink/60 tabular-nums">{yearOf(world, event.tick)}</span>
      <span className="font-serif text-sm">{event.text}</span>
    </button>
  )
}

export function Toasts() {
  const toasts = useSim((s) => s.toasts)
  return (
    <div className="absolute top-11 right-2 z-10 flex w-80 max-w-[90%] flex-col gap-1 md:top-2">
      {toasts.map((t) => (
        <Notice key={t.id} toast={t} />
      ))}
    </div>
  )
}
