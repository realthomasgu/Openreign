import { create } from 'zustand'
import { makeScheduler } from '../ai/scheduler.ts'
import { type WorldConfig, engineVersion } from '../engine/config.ts'
import type { Reign, Snapshot } from '../engine/history.ts'
import type { Event, World } from '../engine/types.ts'
import type { MapMode } from '../render/modes.ts'
import type { Command, Report, Rule, Script } from '../worker/protocol.ts'
import { cadenceFor, nameConnections, providerFor, ruleOf, setBusy, useAi } from './ai.ts'
import type { ReplayFile } from './files.ts'
import type { Entry } from './replay.ts'
import { putSave } from './saves.ts'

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
  // decisions and changes of ruler, appended in place
  log: Entry[]
  // a snapshot each 10 years and each ruler, appended in place
  snapshots: Snapshot[]
  reigns: Reign[]
  // a late council holds the clock
  held: boolean
  rate: number
  paused: boolean
  done: boolean
  mode: MapMode
  civ: number
  province: number
  toasts: Toast[]
  // a request to move the camera
  sight: Sight | null
  // the home screen's world: regents only, never autosaved
  demo: boolean
  // the worker died
  failure: string
}

export const useSim = create<Sim>(() => ({
  world: null,
  events: [],
  fresh: [],
  trend: [],
  log: [],
  snapshots: [],
  reigns: [],
  held: false,
  rate: paces[0].rate,
  paused: false,
  done: false,
  mode: 'political',
  civ: -1,
  province: -1,
  toasts: [],
  sight: null,
  demo: false,
  failure: '',
}))

let worker: Worker | null = null
let toastId = 0

function send(command: Command) {
  worker?.postMessage(command)
}

const scheduler = makeScheduler({
  provider: providerFor,
  deliver: (decision) => send({ type: 'decision', decision }),
  busy: setBusy,
  failed: (error) => useAi.setState({ error }),
})

const demoRule: Rule = { rule: 'regent', live: ['regent'], pacing: 'adaptive', custom: '' }

let rule = ''
useAi.subscribe((s) => {
  if (useSim.getState().demo) return
  const next = ruleOf(s)
  const key = JSON.stringify(next)
  if (key === rule) return
  rule = key
  send({ type: 'rule', rule: next })
})

function receive(report: Report) {
  if (report.type === 'council') {
    scheduler.ask(report.ask)
    return
  }
  if (report.type === 'world') {
    useSim.setState({ world: report.world })
    return
  }
  const s = useSim.getState()
  if (!s.world) return
  for (const e of report.events) s.events.push(e)
  for (const e of report.entries) s.log.push(e)
  for (const shot of report.snapshots) s.snapshots.push(shot)
  for (const reign of report.reigns) s.reigns.push(reign)
  // fast-forward outruns the reader, so it raises no toasts
  const loud = s.rate > 20 || report.quiet ? [] : report.events.filter((e) => e.weight >= 3)
  const strike = loud.find((e) => e.type === 'nuclear_strike')
  useSim.setState({
    world: { ...s.world, ...report.state },
    fresh: report.events,
    trend: report.trend,
    held: report.held,
    done: report.done,
    toasts: [...s.toasts, ...loud.map((event) => ({ id: ++toastId, event }))].slice(-3),
    sight: strike ? { kind: 'strike', id: strike.province } : s.sight,
  })
}

type Start = { script?: Script; paused?: boolean; demo?: boolean; rate?: number }

// councilYears 0 picks a cadence to suit the models
export function startWorld(config: WorldConfig, { script, paused = false, demo = false, rate = paces[0].rate }: Start = {}) {
  worker?.terminate()
  worker = new Worker(new URL('../worker/sim.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent<Report>) => receive(e.data)
  worker.onerror = (e) => {
    e.preventDefault()
    useSim.setState({ failure: e.message || 'The simulation stopped without a message.', paused: true })
  }
  scheduler.clear()
  useSim.setState({
    world: null,
    events: [],
    fresh: [],
    trend: [],
    log: [],
    snapshots: [],
    reigns: [],
    held: false,
    rate,
    paused,
    done: false,
    civ: -1,
    province: -1,
    toasts: [],
    demo,
    failure: '',
  })
  lastSave = 0
  let next = demoRule
  if (!demo) {
    nameConnections(config.realms.map((r) => r.ai ?? ''))
    next = ruleOf(useAi.getState())
  }
  rule = JSON.stringify(next)
  const councilYears = config.councilYears || (demo ? 5 : cadenceFor(config.realms))
  send({ type: 'start', config: { ...config, councilYears }, rule: next, script })
  send({ type: 'pace', rate: paused ? 0 : rate })
}

export function stopWorld() {
  worker?.terminate()
  worker = null
  scheduler.clear()
  useSim.setState({ world: null, demo: false, done: false, toasts: [] })
}

// the demo becomes the reader's own world
export function adoptDemo() {
  if (!useSim.getState().demo) return
  useSim.setState({ demo: false })
  const next = ruleOf(useAi.getState())
  rule = JSON.stringify(next)
  send({ type: 'rule', rule: next })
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

// the running world as a replay, up to the last frame
export function currentRun(): ReplayFile | null {
  const { world, log } = useSim.getState()
  if (!world) return null
  const living = world.civs.filter((c) => c.alive)
  const top = living.reduce((a, b) => (b.stats.power > a.stats.power ? b : a), living[0])
  const year = world.config.rules.startYear + Math.floor(world.tick / 4)
  const name = top ? `${top.name}, year ${year}` : `Year ${year}`
  return { kind: 'replay', engine: engineVersion, name, config: world.config, log: [...log], tick: world.tick }
}

// from the end resumes where the run stopped. From the start plays it back at pace.
export function playRun(file: ReplayFile, from: 'end' | 'start') {
  const script = { log: file.log, until: file.tick, jump: from === 'end' ? file.tick : 0 }
  startWorld(file.config, { script, paused: from === 'end' })
}

export const autosaveId = 'autosave'
let lastSave = 0
let saving = true

export function stopAutosave() {
  saving = false
}

// keeps the reader's world in IndexedDB for Continue
export async function autosave() {
  const { demo, failure, world } = useSim.getState()
  if (!saving || demo || failure || !world || world.tick < 4 || world.tick === lastSave) return
  const run = currentRun()
  if (!run) return
  lastSave = world.tick
  await putSave({ ...run, id: autosaveId, saved: Date.now() })
}

setInterval(() => autosave().catch(() => {}), 20000)
addEventListener('pagehide', () => autosave().catch(() => {}))
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') autosave().catch(() => {})
})
