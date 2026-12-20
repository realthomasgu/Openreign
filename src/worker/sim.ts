import { step } from '../engine/step.ts'
import type { Event, World } from '../engine/types.ts'
import { generateWorld } from '../worldgen/index.ts'
import type { Command, Report } from './protocol.ts'

const frameGap = 50
const trendEvery = 20
const trendLength = 48

let world: World | null = null
let rate = 0
let owed = 0
let last = 0
let sent = 0
let dirty = false
let fresh: Event[] = []
let trend: number[][] = []

function post(report: Report) {
  postMessage(report)
}

function finished(w: World): boolean {
  const { startYear, endYear } = w.config.rules
  return w.tick >= (endYear - startYear) * 4
}

function sample(w: World) {
  for (const civ of w.civs) {
    const line = (trend[civ.id] ??= [])
    line.push(civ.alive ? Math.round(civ.stats.power) : 0)
    if (line.length > trendLength) line.shift()
  }
}

function report(w: World) {
  post({
    type: 'frame',
    state: {
      tick: w.tick,
      provinces: w.provinces,
      civs: w.civs,
      armies: w.armies,
      wings: w.wings,
      treaties: w.treaties,
      wars: w.wars,
      winter: w.winter,
    },
    events: fresh,
    trend,
    done: finished(w),
  })
  fresh = []
  dirty = false
  sent = performance.now()
}

function turn() {
  const w = world
  if (!w) return
  const now = performance.now()
  // a stalled tab owes no more than a tenth of a second of catching up
  owed = Math.min(owed + ((now - last) * rate) / 1000, Math.max(1, rate / 10))
  last = now
  while (owed >= 1 && !finished(w) && performance.now() - now < 30) {
    owed--
    for (const e of step(w).events) fresh.push(e)
    if (w.tick % trendEvery === 0) sample(w)
    dirty = true
  }
  if (dirty && now - sent >= frameGap) report(w)
}

onmessage = (e: MessageEvent<Command>) => {
  const command = e.data
  if (command.type === 'pace') {
    rate = command.rate
    return
  }
  world = generateWorld(command.config)
  trend = []
  fresh = []
  owed = 0
  last = performance.now()
  sample(world)
  post({ type: 'world', world })
}

setInterval(turn, 10)
