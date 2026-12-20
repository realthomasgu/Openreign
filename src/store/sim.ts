import { create } from 'zustand'
import type { WorldConfig } from '../engine/config.ts'
import type { Event, World } from '../engine/types.ts'
import type { MapMode } from '../render/modes.ts'
import type { Command, Report } from '../worker/protocol.ts'

// seasons per second
export const paces = [
  { label: '1×', rate: 4 },
  { label: '2×', rate: 8 },
  { label: '5×', rate: 20 },
  { label: 'Fast', rate: 160 },
]

export type Toast = { id: number; event: Event }
export type Sight = { kind: 'civ' | 'cell' | 'strike'; id: number }

type Sim = {
  world: World | null
  // the whole log, appended in place
  events: Event[]
  // what the last frame brought
  fresh: Event[]
  trend: number[][]
  rate: number
  paused: boolean
  done: boolean
  mode: MapMode
  civ: number
  province: number
  toasts: Toast[]
  // a request to move the camera
  sight: Sight | null
}

export const useSim = create<Sim>(() => ({
  world: null,
  events: [],
  fresh: [],
  trend: [],
  rate: paces[0].rate,
  paused: false,
  done: false,
  mode: 'political',
  civ: -1,
  province: -1,
  toasts: [],
  sight: null,
}))

let worker: Worker | null = null
let toastId = 0

function send(command: Command) {
  worker?.postMessage(command)
}

function receive(report: Report) {
  if (report.type === 'world') {
    useSim.setState({ world: report.world })
    return
  }
  const s = useSim.getState()
  if (!s.world) return
  for (const e of report.events) s.events.push(e)
  // fast-forward outruns the reader, so it raises no toasts
  const loud = s.rate > 20 ? [] : report.events.filter((e) => e.weight >= 3)
  const strike = loud.find((e) => e.type === 'nuclear_strike')
  useSim.setState({
    world: { ...s.world, ...report.state },
    fresh: report.events,
    trend: report.trend,
    done: report.done,
    toasts: [...s.toasts, ...loud.map((event) => ({ id: ++toastId, event }))].slice(-3),
    sight: strike ? { kind: 'strike', id: strike.province } : s.sight,
  })
}

export function startWorld(config: WorldConfig) {
  worker?.terminate()
  worker = new Worker(new URL('../worker/sim.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent<Report>) => receive(e.data)
  const rate = paces[0].rate
  useSim.setState({
    world: null,
    events: [],
    fresh: [],
    trend: [],
    rate,
    paused: false,
    done: false,
    civ: -1,
    province: -1,
    toasts: [],
  })
  send({ type: 'start', config })
  send({ type: 'pace', rate })
}

export function setPace(rate: number) {
  useSim.setState({ rate, paused: false })
  send({ type: 'pace', rate })
}

export function togglePause() {
  const { rate, paused } = useSim.getState()
  useSim.setState({ paused: !paused })
  send({ type: 'pace', rate: paused ? rate : 0 })
}

export function setMode(mode: MapMode) {
  useSim.setState({ mode })
}

export function select(civ: number, province = -1) {
  useSim.setState({ civ, province })
}

export function lookAt(sight: Sight) {
  useSim.setState({ sight })
}

export function dismiss(id: number) {
  useSim.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
}
