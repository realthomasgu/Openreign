import { parseArgs } from 'node:util'
import { defaultConfig, defaultRules, eras } from '../src/engine/config.ts'
import { record, startHistory, worldHash } from '../src/engine/history.ts'
import { step } from '../src/engine/step.ts'
import { eraOf } from '../src/engine/techs.ts'
import type { Civ, World } from '../src/engine/types.ts'
import { generateWorld } from '../src/worldgen/index.ts'
import { rulePresets } from '../src/worldgen/presets.ts'

const { values } = parseArgs({
  options: {
    seed: { type: 'string', default: '1' },
    seeds: { type: 'string', default: '1' },
    years: { type: 'string', default: '1000' },
    civs: { type: 'string', default: '8' },
    provinces: { type: 'string', default: '600' },
    era: { type: 'string', default: '0' },
    events: { type: 'string', default: '0' },
    trace: { type: 'string', default: '0' },
    preset: { type: 'string', default: 'balanced' },
  },
})

function trace(world: World) {
  const alive = world.civs.filter((c) => c.alive)
  const mean = (pick: (c: Civ) => number) => alive.reduce((sum, c) => sum + pick(c), 0) / alive.length
  const big = alive.reduce((a, b) => (b.stats.provinces > a.stats.provinces ? b : a))
  const claimed = world.map.land.filter((id) => world.provinces[id].owner >= 0)
  const unrest = claimed.reduce((sum, id) => sum + world.provinces[id].unrest, 0) / claimed.length
  const row = {
    year: world.tick / 4,
    civs: alive.length,
    claimed: `${Math.round((claimed.length / world.map.land.length) * 100)}%`,
    top: `${Math.round((big.stats.provinces / world.map.land.length) * 100)}%`,
    topLoad: (big.stats.load / big.stats.capacity).toFixed(2),
    topStab: big.stability.toFixed(2),
    people: Math.round(alive.reduce((sum, c) => sum + c.stats.population, 0) / 1000) + 'k',
    revenue: Math.round(mean((c) => c.stats.revenue)),
    treasury: Math.round(mean((c) => c.treasury)),
    techs: mean((c) => c.techs.length).toFixed(1),
    army: Math.round(mean((c) => c.stats.army)),
    load: mean((c) => c.stats.load / c.stats.capacity).toFixed(2),
    stability: mean((c) => c.stability).toFixed(2),
    unrest: unrest.toFixed(2),
    wars: world.wars.length,
    rebels: world.armies.filter((a) => a.owner < 0).length,
    wings: world.wings.length,
    warheads: alive.reduce((sum, c) => sum + c.nuclear.warheads, 0),
  }
  console.log(
    Object.entries(row)
      .map(([k, v]) => `${k} ${v}`)
      .join('  '),
  )
}

const found = rulePresets.find((p) => p.id === values.preset)
if (!found) throw new Error(`presets: ${rulePresets.map((p) => p.id).join(', ')}`)
const preset = found

function run(seed: string) {
  const years = Number(values.years)
  const world = generateWorld({
    ...defaultConfig,
    seed,
    civs: Number(values.civs),
    provinces: Number(values.provinces),
    rules: { ...defaultRules, startEra: Number(values.era), endYear: years, ...preset.patch },
  })
  const history = startHistory(world)
  const founders = world.civs.length
  const started = performance.now()
  const every = Number(values.trace) * 4
  for (let tick = 0; tick < years * 4; tick++) {
    record(history, world, step(world))
    if (every > 0 && world.tick % every === 0) trace(world)
  }
  const seconds = (performance.now() - started) / 1000

  const count = (type: string, weight = 0) => history.events.filter((e) => e.type === type && e.weight >= weight).length
  let leader = -1
  let leadChanges = -1
  for (const snap of history.snapshots) {
    const top = snap.civs.reduce((a, b) => (b.provinces > a.provinces ? b : a), snap.civs[0])
    if (top && top.id !== leader) {
      leader = top.id
      leadChanges++
    }
  }
  const alive = world.civs.filter((c) => c.alive).sort((a, b) => b.stats.provinces - a.stats.provinces)
  const land = world.map.land.length
  const share = alive.slice(0, 5).map((c) => `${c.name} ${Math.round((c.stats.provinces / land) * 100)}%`)
  const people = alive.reduce((sum, c) => sum + c.stats.population, 0)
  const era = Math.max(...alive.map(eraOf))
  const armed = alive.filter((c) => c.nuclear.warheads > 0).length

  const summary = {
    seed,
    seconds: Number(seconds.toFixed(1)),
    hash: worldHash(world),
    alive: alive.length,
    successors: world.civs.length - founders,
    fallen: world.civs.length - alive.length,
    wars: count('war', 3),
    collapses: count('collapse'),
    civilWars: count('civil_war'),
    secessions: count('secession'),
    leadChanges,
    era: eras[era],
    people,
    armed,
    strikes: world.strikes,
    winters: count('nuclear_winter'),
  }
  console.log(
    Object.entries(summary)
      .map(([k, v]) => `${k} ${v}`)
      .join('  '),
  )
  console.log(`  ${share.join(', ')}`)
  const least = Number(values.events)
  if (least > 0) {
    for (const e of history.events) {
      if (e.weight >= least) console.log(`  ${world.config.rules.startYear + Math.floor(e.tick / 4)}  ${e.text}`)
    }
  }
  return summary
}

const first = Number(values.seed)
const runs = Array.from({ length: Number(values.seeds) }, (_, i) =>
  run(String(Number.isNaN(first) ? values.seed : first + i)),
)
if (runs.length > 1) {
  const share = (test: (r: (typeof runs)[number]) => boolean) => `${runs.filter(test).length}/${runs.length}`
  console.log(
    `lead changed ${share((r) => r.leadChanges > 0)}  successors ${share((r) => r.successors > 0)}  ` +
      `armed x2 ${share((r) => r.armed >= 2)}  strikes ${share((r) => r.strikes > 0)}  ` +
      `slowest ${Math.max(...runs.map((r) => r.seconds))}s`,
  )
}
