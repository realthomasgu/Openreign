import { describe, expect, it } from 'vitest'
import { type Reign, noteReigns } from '../src/engine/history.ts'
import { warRecords, worldAt } from '../src/store/chronicle.ts'
import { makeWorld, run } from './helpers.ts'

describe('history explorer', () => {
  const world = makeWorld('chronicle', { warCost: 0.5 })
  const reigns: Reign[] = []
  const latest: Reign[] = []
  noteReigns(reigns, latest, world)
  const history = run(world, 400, (w) => noteReigns(reigns, latest, w))
  const wars = warRecords(history.events, world)

  it('rebuilds each war from the log', () => {
    expect(wars.length).toBeGreaterThan(3)
    const live = new Set(world.wars.map((w) => w.id))
    for (const war of wars) {
      expect(war.attackers.length).toBeGreaterThan(0)
      expect(war.defenders.length).toBeGreaterThan(0)
      // a war ends with peace or the fall of a side, or still runs
      expect(war.end >= 0 || live.has(war.id)).toBe(true)
      for (const e of war.battles) expect(e.tick).toBeGreaterThanOrEqual(war.start)
    }
  })

  it('lists rulers in order', () => {
    expect(reigns.length).toBeGreaterThan(world.civs.length)
    for (const civ of world.civs) {
      const mine = reigns.filter((r) => r.civ === civ.id)
      expect(mine.length).toBeGreaterThan(0)
      for (let i = 1; i < mine.length; i++) expect(mine[i].since).toBeGreaterThanOrEqual(mine[i - 1].since)
    }
  })

  it('redraws the map at a past year', () => {
    const shot = history.snapshots[10]
    const past = worldAt(world, shot, history.events)
    expect(past.tick).toBe(shot.tick)
    world.map.land.forEach((id, i) => expect(past.provinces[id].owner).toBe(shot.owners[i]))
    expect(past.civs.filter((c) => c.alive).map((c) => c.id)).toEqual(shot.civs.map((c) => c.id))
    expect(world.provinces.some((p, id) => p.owner !== past.provinces[id].owner)).toBe(true)
  })
})
