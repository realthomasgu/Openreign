import type { StepResult } from './step.ts'
import type { Event, World } from './types.ts'

export type CivRecord = {
  id: number
  provinces: number
  population: number
  army: number
  treasury: number
  techs: number
}

// owners follow map.land order
export type Snapshot = { tick: number; owners: number[]; civs: CivRecord[] }

export type History = { events: Event[]; snapshots: Snapshot[] }

export const snapshotEvery = 40

export function snapshot(world: World): Snapshot {
  return {
    tick: world.tick,
    owners: world.map.land.map((id) => world.provinces[id].owner),
    civs: world.civs
      .filter((c) => c.alive)
      .map((c) => ({
        id: c.id,
        provinces: c.stats.provinces,
        population: c.stats.population,
        army: c.stats.army,
        treasury: Math.round(c.treasury),
        techs: c.techs.length,
      })),
  }
}

export function startHistory(world: World): History {
  return { events: [], snapshots: [snapshot(world)] }
}

// call after each step
export function record(history: History, world: World, result: StepResult) {
  for (const event of result.events) history.events.push(event)
  if (world.tick % snapshotEvery === 0) history.snapshots.push(snapshot(world))
}

// FNV-1a over everything that changes
export function worldHash(world: World): string {
  const text = JSON.stringify({ ...world, map: null, cultures: null })
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return (h >>> 0).toString(16).padStart(8, '0')
}
