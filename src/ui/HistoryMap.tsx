import { useEffect, useRef, useState } from 'react'
import type { World } from '../engine/types.ts'
import { type MapView, createMapView } from '../render/view.ts'

export type Focus = { cell: number; n: number }

type Tip = { cell: number; x: number; y: number }

export function HistoryMap({
  world,
  civ,
  focus,
  onPick,
}: {
  world: World
  civ: number
  focus: Focus | null
  onPick: (civ: number) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<MapView | null>(null)
  const shown = useRef(world)
  const picked = useRef(onPick)
  const [tip, setTip] = useState<Tip | null>(null)
  useEffect(() => {
    shown.current = world
    picked.current = onPick
  })

  useEffect(() => {
    const created = createMapView(host.current!, shown.current, {
      pick(cell) {
        picked.current(cell < 0 ? -1 : shown.current.provinces[cell].owner)
      },
      hover(cell, x, y) {
        setTip(cell < 0 ? null : { cell, x, y })
      },
    })
    view.current = created
    return () => {
      created.destroy()
      view.current = null
    }
  }, [world.map])

  useEffect(() => view.current?.update(world, []), [world])
  useEffect(() => view.current?.look({ mode: 'political', civ, province: -1 }), [civ, world.map])
  useEffect(() => {
    if (focus) view.current?.flyToCell(focus.cell)
  }, [focus])

  const owner = tip ? world.provinces[tip.cell].owner : -1
  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={host} className="relative h-full w-full touch-none" />
      {tip && (
        <div
          className="pointer-events-none absolute z-10 border border-ink/50 bg-paper px-2 py-1 text-xs whitespace-nowrap"
          style={{ left: tip.x + 14, top: tip.y + 14 }}
        >
          <div className="font-serif text-sm">{world.map.cells[tip.cell].name}</div>
          <div className="text-ink/70">{owner >= 0 ? world.civs[owner].name : 'Unclaimed'}</div>
        </div>
      )}
    </div>
  )
}
