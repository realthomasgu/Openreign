import type { CivRecord, Reign, Snapshot } from '../engine/history.ts'
import type { Event, World } from '../engine/types.ts'

export type Member = { civ: number; joined: number; left: number }

// end -1 while the war goes on. score runs -100 to 100, positive when the attackers lead.
export type WarRecord = {
  id: number
  name: string
  cause: string
  start: number
  end: number
  attackers: Member[]
  defenders: Member[]
  score: number
  outcome: string
  battles: Event[]
  sieges: Event[]
  strikes: Event[]
}

export function warRecords(events: Event[], world: World): WarRecord[] {
  const wars = new Map<number, WarRecord>()
  for (const e of events) {
    const id = e.data?.war
    if (typeof id !== 'number' || id < 0) continue
    if (e.type === 'war' && e.data?.name) {
      wars.set(id, {
        id,
        name: String(e.data.name),
        cause: String(e.data.cause ?? 'conquest'),
        start: e.tick,
        end: -1,
        attackers: [{ civ: e.actors[0], joined: e.tick, left: -1 }],
        defenders: [{ civ: e.actors[1], joined: e.tick, left: -1 }],
        score: 0,
        outcome: '',
        battles: [],
        sieges: [],
        strikes: [],
      })
      continue
    }
    const war = wars.get(id)
    if (!war) continue
    if (e.type === 'war') {
      const side = war.attackers.some((m) => m.civ === e.actors[1]) ? war.attackers : war.defenders
      side.push({ civ: e.actors[0], joined: e.tick, left: -1 })
    } else if (e.type === 'peace' && e.data?.name) {
      war.end = e.tick
      war.score = Number(e.data.score ?? 0)
      war.outcome = e.text
    } else if (e.type === 'peace') {
      const member = [...war.attackers, ...war.defenders].find((m) => m.civ === e.actors[0] && m.left < 0)
      if (member) member.left = e.tick
    } else if (e.type === 'battle') war.battles.push(e)
    else if (e.type === 'siege') war.sieges.push(e)
    else if (e.type === 'nuclear_strike') war.strikes.push(e)
  }
  for (const live of world.wars) {
    const war = wars.get(live.id)
    if (war) war.score = Math.round(live.score)
  }
  return [...wars.values()]
}

export function verdict(war: WarRecord): string {
  if (war.end < 0) return 'Under way'
  if (Math.abs(war.score) < 10) return 'Stalemate'
  return war.score > 0 ? 'Attackers won' : 'Defenders won'
}

// which side a civ fought on, and how that side fared
export function resultFor(war: WarRecord, civ: number): string {
  const attacker = war.attackers.some((m) => m.civ === civ)
  if (war.end < 0) return attacker ? 'Attacking' : 'Defending'
  if (Math.abs(war.score) < 10) return 'Stalemate'
  return war.score > 0 === attacker ? 'Won' : 'Lost'
}

export function reignsOf(reigns: Reign[], civ: number): Reign[] {
  return reigns.filter((r) => r.civ === civ)
}

// the world as it stood at a snapshot, for the map. Armies, wars and fallout are not kept.
export function worldAt(world: World, shot: Snapshot, events: Event[]): World {
  const provinces = world.provinces.slice()
  world.map.land.forEach((id, i) => {
    provinces[id] = { ...world.provinces[id], owner: shot.owners[i], occupier: -1, fallout: 0, crater: false }
  })
  for (const e of events) {
    if (e.tick > shot.tick) break
    if (e.type === 'nuclear_strike' && e.province >= 0) provinces[e.province].crater = true
  }
  const records = new Map(shot.civs.map((c) => [c.id, c]))
  const civs = world.civs.map((civ) => {
    const r = records.get(civ.id)
    return { ...civ, alive: r !== undefined, capital: r?.capital ?? civ.capital }
  })
  return {
    ...world,
    tick: shot.tick,
    provinces,
    civs,
    armies: [],
    wings: [],
    wars: [],
    treaties: [],
    proposals: [],
    launches: [],
    winter: 0,
  }
}

// points are [tick, value]
export type Series = { id: number; colour: string; points: [number, number][] }

export const metrics = {
  provinces: 'Land',
  population: 'People',
  revenue: 'Income',
  army: 'Army',
  techs: 'Techs',
} satisfies Partial<Record<keyof CivRecord, string>>
export type Metric = keyof typeof metrics

export function seriesOf(shots: Snapshot[], colours: string[], metric: Metric, only = -1): Series[] {
  const lines = new Map<number, Series>()
  for (const shot of shots) {
    for (const c of shot.civs) {
      if (only >= 0 && c.id !== only) continue
      let line = lines.get(c.id)
      if (!line) lines.set(c.id, (line = { id: c.id, colour: colours[c.id], points: [] }))
      line.points.push([shot.tick, c[metric]])
    }
  }
  return [...lines.values()]
}
