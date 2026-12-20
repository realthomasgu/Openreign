import { brief } from '../ai/briefing.ts'
import { type Memory, remember } from '../ai/memory.ts'
import { inBrowser } from '../ai/provider.ts'
import { type Reign, type Snapshot, noteReigns, snapshot, snapshotEvery } from '../engine/history.ts'
import { step } from '../engine/step.ts'
import type { Civ, Decision, Event, World } from '../engine/types.ts'
import type { Entry } from '../store/replay.ts'
import { generateWorld } from '../worldgen/index.ts'
import type { Command, Report, Rule, Script } from './protocol.ts'

const frameGap = 50
const trendEvery = 20
const trendLength = 48
// above this rate the regents rule and councils wait for watch speed
const watchRate = 20

let world: World | null = null
let rule: Rule = { rule: 'regent', live: ['regent'], pacing: 'adaptive', custom: '' }
let script: Script | null = null
let cursor = 0
let rate = 0
let owed = 0
let last = 0
let sent = 0
let dirty = false
let held = false
let fresh: Event[] = []
let entries: Entry[] = []
let trend: number[][] = []
let shots: Snapshot[] = []
let reigns: Reign[] = []
let latest: Reign[] = []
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

function report(w: World, quiet = false) {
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
    snapshots: shots,
    reigns,
    held,
    done: finished(w),
    quiet,
  })
  fresh = []
  entries = []
  shots = []
  reigns = []
  dirty = false
  sent = performance.now()
}

// a council more than a year late holds the clock. Strict mode waits for each one.
function waiting(w: World): boolean {
  if (rate > watchRate) return false
  for (const asked of pending.values()) if (rule.pacing === 'strict' || w.tick - asked >= 4) return true
  return false
}

// the founding realm a civ grew out of
function root(w: World, civ: Civ): Civ {
  while (civ.parent >= 0) civ = w.civs[civ.parent]
  return civ
}

function wanted(w: World, civ: Civ): string {
  const pick = w.config.realms[root(w, civ).id]?.ai || rule.rule
  return rule.live.includes(pick) ? pick : 'regent'
}

function seat(w: World) {
  for (const civ of w.civs) {
    if (!civ.alive) continue
    const ai = wanted(w, civ)
    if (civ.ai === ai) continue
    civ.ai = ai
    entries.push({ tick: w.tick, civ: civ.id, ai })
  }
}

// a council asked before a load or a change of ruler has no one waiting on it
function reask(w: World) {
  for (const civ of w.civs) {
    if (!civ.alive || civ.ai === 'regent' || !civ.council.asked || pending.has(civ.id)) continue
    if (!inbox.some((d) => d.civ === civ.id)) call(w, civ.id)
  }
}

function call(w: World, civ: number) {
  if (rate > watchRate) {
    inbox.push({ civ, regent: true, note: 'The regent ruled through fast-forward.' })
    return
  }
  pending.set(civ, w.tick)
  const ruler = w.civs[civ]
  const extra = [rule.custom, w.config.realms[root(w, ruler).id]?.prompt].filter(Boolean).join('\n')
  const briefing = brief(w, ruler, memories[civ], inBrowser(ruler.ai) ? 'small' : 'large', extra)
  post({ type: 'council', ask: { ...briefing, civ, tick: w.tick, ai: ruler.ai } })
}

function playback(w: World, log: Entry[]): Decision[] {
  const decisions: Decision[] = []
  while (cursor < log.length && log[cursor].tick === w.tick) {
    const entry = log[cursor++]
    if (entry.ai !== undefined) w.civs[entry.civ].ai = entry.ai
    if (entry.decision) decisions.push(entry.decision)
    entries.push(entry)
  }
  return decisions
}

function advance(w: World) {
  const replaying = script !== null && w.tick < script.until
  let decisions: Decision[]
  if (script && replaying) decisions = playback(w, script.log)
  else {
    seat(w)
    reask(w)
    decisions = inbox
    inbox = []
    for (const decision of decisions) entries.push({ tick: w.tick, civ: decision.civ, decision })
  }
  const result = step(w, decisions)
  remember(memories, w, result.events)
  for (const e of result.events) fresh.push(e)
  if (!replaying) for (const civ of result.councils) call(w, civ)
  if (w.tick % trendEvery === 0) sample(w)
  if (w.tick % snapshotEvery === 0) shots.push(snapshot(w))
  noteReigns(reigns, latest, w)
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
    for (const civ of pending.keys()) if (world && wanted(world, world.civs[civ]) !== world.civs[civ].ai) pending.delete(civ)
    return
  }
  if (command.type === 'decision') {
    if (!pending.delete(command.decision.civ)) return
    inbox.push(command.decision)
    return
  }
  rule = command.rule
  script = command.script ?? null
  cursor = 0
  world = generateWorld(command.config)
  trend = []
  fresh = []
  entries = []
  shots = [snapshot(world)]
  reigns = []
  latest = []
  noteReigns(reigns, latest, world)
  memories = []
  inbox = []
  pending.clear()
  held = false
  sample(world)
  while (script && world.tick < script.jump && !finished(world)) advance(world)
  post({ type: 'world', world })
  if (script && script.jump > 0) report(world, true)
  owed = 0
  last = performance.now()
}

setInterval(turn, 10)
