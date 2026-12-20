import { brief } from '../ai/briefing.ts'
import { type Memory, remember } from '../ai/memory.ts'
import { step } from '../engine/step.ts'
import type { Decision, Event, World } from '../engine/types.ts'
import type { Entry } from '../store/replay.ts'
import { generateWorld } from '../worldgen/index.ts'
import type { Command, Report, Rule } from './protocol.ts'

const frameGap = 50
const trendEvery = 20
const trendLength = 48
// above this rate the regents rule and councils wait for watch speed
const watchRate = 20

let world: World | null = null
let rule: Rule = { rule: 'regent', size: 'small', pacing: 'adaptive', custom: '' }
let rate = 0
let owed = 0
let last = 0
let sent = 0
let dirty = false
let held = false
let fresh: Event[] = []
let entries: Entry[] = []
let trend: number[][] = []
let memories: Memory[] = []
let inbox: Decision[] = []
// civ -> tick the council was called
const pending = new Map<number, number>()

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
      proposals: w.proposals,
      winter: w.winter,
    },
    events: fresh,
    trend,
    entries,
    held,
    done: finished(w),
  })
  fresh = []
  entries = []
  dirty = false
  sent = performance.now()
}

// a council more than a year late holds the clock. Strict mode waits for each one.
function waiting(w: World): boolean {
  if (rate > watchRate) return false
  for (const asked of pending.values()) if (rule.pacing === 'strict' || w.tick - asked >= 4) return true
  return false
}

function seat(w: World) {
  for (const civ of w.civs) {
    if (!civ.alive || civ.ai === rule.rule) continue
    civ.ai = rule.rule
    entries.push({ tick: w.tick, civ: civ.id, ai: civ.ai })
  }
}

function call(w: World, civ: number) {
  if (rate > watchRate) {
    inbox.push({ civ, regent: true, note: 'The regent ruled through fast-forward.' })
    return
  }
  pending.set(civ, w.tick)
  const briefing = brief(w, w.civs[civ], memories[civ], rule.size, rule.custom)
  post({ type: 'council', ask: { ...briefing, civ, tick: w.tick, ai: w.civs[civ].ai } })
}

function advance(w: World) {
  seat(w)
  const decisions = inbox
  inbox = []
  for (const decision of decisions) entries.push({ tick: w.tick, civ: decision.civ, decision })
  const result = step(w, decisions)
  remember(memories, w, result.events)
  for (const e of result.events) fresh.push(e)
  for (const civ of result.councils) call(w, civ)
  if (w.tick % trendEvery === 0) sample(w)
  dirty = true
}

function turn() {
  const w = world
  if (!w) return
  const now = performance.now()
  // a stalled tab owes no more than a tenth of a second of catching up
  owed = Math.min(owed + ((now - last) * rate) / 1000, Math.max(1, rate / 10))
  last = now
  let stuck = false
  while (owed >= 1 && !finished(w) && performance.now() - now < 30) {
    stuck = waiting(w)
    if (stuck) {
      owed = 0
      break
    }
    owed--
    advance(w)
  }
  if (stuck !== held) {
    held = stuck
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
  if (command.type === 'rule') {
    rule = command.rule
    if (rule.rule === 'regent') pending.clear()
    return
  }
  if (command.type === 'decision') {
    if (!pending.delete(command.decision.civ)) return
    inbox.push(command.decision)
    return
  }
  rule = command.rule
  world = generateWorld(command.config)
  trend = []
  fresh = []
  entries = []
  memories = []
  inbox = []
  pending.clear()
  owed = 0
  last = performance.now()
  sample(world)
  post({ type: 'world', world })
}

setInterval(turn, 10)
