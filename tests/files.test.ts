import { describe, expect, it } from 'vitest'
import { defaultConfig, defaultRules } from '../src/engine/config.ts'
import { worldHash } from '../src/engine/history.ts'
import { step } from '../src/engine/step.ts'
import type { Decision } from '../src/engine/types.ts'
import { packReplay, packScenario, readFile, scenarioOf } from '../src/store/files.ts'
import { type Entry, replay } from '../src/store/replay.ts'
import { generateWorld } from '../src/worldgen/index.ts'

const config = { ...defaultConfig, seed: 'files-1', rules: { ...defaultRules, endYear: 150 } }

function ruled() {
  const world = generateWorld(config)
  const log: Entry[] = [{ tick: 0, civ: 2, ai: 'model' }]
  world.civs[2].ai = 'model'
  let decisions: Decision[] = []
  while (world.tick < 400) {
    for (const decision of decisions) log.push({ tick: world.tick, civ: decision.civ, decision })
    const { councils } = step(world, decisions)
    decisions = councils.map((civ) => ({
      civ,
      budget: { military: 10, infrastructure: 50, research: 30, reserves: 10 },
      actions: [{ type: 'set_tax', rate: 0.4 }],
      rationale: 'Build roads.',
    }))
  }
  return { world, log }
}

describe('replay files', () => {
  it('survive export and import with the same final hash', async () => {
    const { world, log } = ruled()
    expect(log.length).toBeGreaterThan(5)
    const blob = await packReplay({ kind: 'replay', engine: 1, name: 'test', config, log, tick: world.tick })
    const file = await readFile(blob)
    if (file.kind !== 'replay') throw new Error('wrong kind')
    expect(worldHash(replay(file.config, file.log, file.tick))).toBe(worldHash(world))
  })

  it('read plain scenarios and refuse junk', async () => {
    const file = await readFile(packScenario(scenarioOf({ ...config, civs: 4 })))
    if (file.kind !== 'scenario') throw new Error(file.kind)
    expect(file.config.civs).toBe(4)
    await expect(readFile(new Blob(['not json']))).rejects.toThrow('not a world')
    const bad = JSON.stringify({ ...scenarioOf(config), config: { ...config, provinces: 9 } })
    await expect(readFile(new Blob([bad]))).rejects.toThrow('provinces')
  })
})

describe('realm setup', () => {
  it('fixes one realm and leaves the rest of the world alone', () => {
    const plain = generateWorld(config)
    const mind = { ...plain.civs[1].personality, aggression: 1 }
    const fixed = generateWorld({
      ...config,
      realms: [{}, { name: 'Ostmark', colour: '#123456', government: 'empire', personality: mind }],
    })
    expect(fixed.civs[1]).toMatchObject({ name: 'Ostmark', colour: '#123456', government: 'empire', personality: mind })
    expect(fixed.civs[0]).toEqual(plain.civs[0])
    expect(fixed.civs[2]).toEqual(plain.civs[2])
    expect(fixed.provinces).toEqual(plain.provinces)
  })
})
