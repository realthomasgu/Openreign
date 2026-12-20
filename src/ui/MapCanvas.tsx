import { useEffect, useRef } from 'react'
import type { World } from '../engine/types.ts'
import { createMapView } from '../render/view.ts'

export function MapCanvas({ world }: { world: World }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => createMapView(host.current!, world), [world])
  return <div ref={host} className="relative h-full w-full touch-none overflow-hidden" />
}
