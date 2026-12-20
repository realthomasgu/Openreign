import { useEffect, useRef } from 'react'
import type { World } from '../engine/types.ts'
import { type MapView, createMapView } from '../render/view.ts'

export function Preview({ world, civ, onPick }: { world: World; civ: number; onPick: (civ: number) => void }) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<MapView | null>(null)
  const pick = useRef(onPick)

  useEffect(() => {
    pick.current = onPick
  })

  useEffect(() => {
    const next = createMapView(host.current!, world, {
      pick: (cell) => pick.current(cell < 0 ? -1 : world.provinces[cell].owner),
      hover: () => {},
    })
    view.current = next
    return () => next.destroy()
  }, [world])

  useEffect(() => {
    view.current?.look({ mode: 'political', civ, province: -1 })
  }, [world, civ])

  return <div ref={host} className="relative h-full w-full touch-none" />
}
