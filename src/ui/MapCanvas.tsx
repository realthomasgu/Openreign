import { useEffect, useRef, useState } from 'react'
import { mapModes, ramps, standings } from '../render/modes.ts'
import { createMapView } from '../render/view.ts'
import { usePrefs } from '../store/prefs.ts'
import { select, useSim } from '../store/sim.ts'
import { num } from './format.ts'

type Tip = { cell: number; x: number; y: number }

function Tooltip({ tip }: { tip: Tip }) {
  const world = useSim.getState().world!
  const cell = world.map.cells[tip.cell]
  const p = world.provinces[tip.cell]
  return (
    <div
      className="pointer-events-none absolute z-10 border border-ink/50 bg-paper px-2 py-1 text-xs whitespace-nowrap"
      style={{ left: tip.x + 14, top: tip.y + 14 }}
    >
      <div className="font-serif text-sm">{cell.name}</div>
      <div className="text-ink/70 tabular-nums">
        {p.owner >= 0 ? world.civs[p.owner].name : 'Unclaimed'} · {num(p.population)} people
      </div>
    </div>
  )
}

function Legend() {
  const mode = useSim((s) => s.mode)
  const chosen = useSim((s) => s.civ >= 0)
  if (mode === 'political' || mode === 'terrain') return null
  const label = mapModes.find((m) => m.id === mode)!.label
  return (
    <div className="pointer-events-none absolute bottom-2 left-2 border border-ink/40 bg-paper/90 px-2 py-1.5 text-[11px]">
      <div className="mb-1 text-[10px] tracking-wider text-ink/60 uppercase">{label}</div>
      {(mode === 'population' || mode === 'wealth' || mode === 'fallout') && (
        <div className="flex items-center gap-1.5">
          <span>Low</span>
          <span className="flex">
            {ramps[mode].map((colour) => (
              <span key={colour} className="h-2.5 w-5" style={{ background: colour }} />
            ))}
          </span>
          <span>High</span>
        </div>
      )}
      {mode === 'war' && <div>Realms at war keep their colour. Hatching marks occupied land.</div>}
      {mode === 'diplomacy' && !chosen && <div>Pick a realm to see how the others stand with it.</div>}
      {mode === 'diplomacy' &&
        chosen &&
        Object.values(standings).map((s) => (
          <div key={s.label} className="flex items-center gap-1.5">
            <span className="size-2.5" style={{ background: s.colour, opacity: 0.7 }} />
            {s.label}
          </div>
        ))}
    </div>
  )
}

export function MapCanvas() {
  const host = useRef<HTMLDivElement>(null)
  const map = useSim((s) => s.world?.map)
  const [tip, setTip] = useState<Tip | null>(null)

  useEffect(() => {
    const first = useSim.getState()
    if (!first.world) return
    const view = createMapView(host.current!, first.world, {
      pick(cell) {
        const world = useSim.getState().world!
        select(cell < 0 ? -1 : world.provinces[cell].owner, cell)
      },
      hover(cell, x, y) {
        setTip(cell < 0 ? null : { cell, x, y })
      },
      calm: () => usePrefs.getState().motion === 'calm',
    })
    view.look({ mode: first.mode, civ: first.civ, province: first.province })
    const stop = useSim.subscribe((s, was) => {
      if (!s.world || s.world.map !== map) return
      if (s.world !== was.world) view.update(s.world, s.fresh)
      if (s.mode !== was.mode || s.civ !== was.civ || s.province !== was.province) {
        view.look({ mode: s.mode, civ: s.civ, province: s.province })
      }
      if (s.sight && s.sight !== was.sight) {
        if (s.sight.kind === 'civ') view.flyToCiv(s.sight.id)
        else if (s.sight.kind === 'cell') view.flyToCell(s.sight.id)
        else if (usePrefs.getState().motion === 'full') view.flyToCell(s.sight.id, true)
      }
    })
    return () => {
      stop()
      view.destroy()
      setTip(null)
    }
  }, [map])

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={host} className="relative h-full w-full touch-none" />
      <Legend />
      {tip && <Tooltip tip={tip} />}
    </div>
  )
}
