import { describe, expect, it } from 'vitest'
import { brief } from '../src/ai/briefing.ts'
import { type Memory, remember } from '../src/ai/memory.ts'
import { actionsFor, parseCouncil } from '../src/ai/schema.ts'
import { defaultConfig, defaultRules } from '../src/engine/config.ts'
import { worldHash } from '../src/engine/history.ts'
import { step } from '../src/engine/step.ts'
import type { Decision } from '../src/engine/types.ts'
import { type Entry, replay } from '../src/store/replay.ts'
import { generateWorld } from '../src/worldgen/index.ts'
import { makeWorld, run } from './helpers.ts'

const answer = (target: number) =>
  JSON.stringify({
    rationale: 'Trade first, then see who grows proud.',
    budget: { military: 20, infrastructure: 40, research: 30, reserves: 10 },
    stances: [{ civ: target, stance: 'friendly' }],
    goals: ['Open the eastern markets'],
    actions: [
      { type: 'propose_treaty', target, treaty: 'trade' },
      { type: 'set_tax', rate: 35 },
      { type: 'declare_war' },
    ],
    message: 'Our caravans would cross your hills in peace.',
  })

describe('council answers', () => {
  const world = makeWorld('ai-1')
  const types = actionsFor(world, world.civs[0])

  it('reads a good answer and skips actions with missing fields', () => {
    const parsed = parseCouncil(0, types, `Sure!\n\`\`\`json\n${answer(1)}\n\`\`\``)
    if (!('decision' in parsed)) throw new Error(parsed.error)
    const d = parsed.decision
    expect(d.actions).toEqual([
      { type: 'propose_treaty', target: 1, treaty: 'trade', against: undefined },
      { type: 'set_tax', rate: 0.35 },
    ])
    expect(d.stances).toEqual({ 1: 'friendly' })
    expect(d.note).toContain('declare_war')
  })

  it('rejects broken answers', () => {
    expect(parseCouncil(0, types, 'I would rather not')).toHaveProperty('error')
    expect(parseCouncil(0, types, '{"rationale": "x"}')).toHaveProperty('error')
    const nuke = answer(1).replace('set_tax","rate":35', 'nuclear_strike","province":4')
    expect(parseCouncil(0, types, nuke)).toHaveProperty('error')
  })

  it('briefs a council within budget', () => {
    const w = makeWorld('ai-2')
    const memories: Memory[] = []
    run(w, 120, undefined)
    const civ = w.civs.find((c) => c.alive)!
    remember(memories, w, [])
    const b = brief(w, civ, memories[civ.id], 'small')
    expect(b.user).toContain(civ.name)
    expect(b.system).toContain('JSON')
    // about four characters a token
    expect((b.system.length + b.user.length) / 4).toBeLessThan(1600)
  })
})

describe('decision log', () => {
  it('replays a world ruled by councils to the same hash', () => {
    const config = { ...defaultConfig, seed: 'ai-3', rules: { ...defaultRules, endYear: 200 } }
    const world = generateWorld(config)
    const log: Entry[] = []
    const late: { due: number; decision: Decision }[] = []
    for (const civ of world.civs) {
      civ.ai = 'model'
      log.push({ tick: 0, civ: civ.id, ai: 'model' })
    }
    let asked = 0
    while (world.tick < 600) {
      const decisions = late.filter((l) => l.due === world.tick).map((l) => l.decision)
      for (const decision of decisions) log.push({ tick: world.tick, civ: decision.civ, decision })
      const { councils } = step(world, decisions)
      for (const civ of councils) {
        asked++
        const other = world.civs.find((c) => c.alive && c.id !== civ)!.id
        const parsed = parseCouncil(civ, actionsFor(world, world.civs[civ]), answer(other))
        const decision = asked % 3 === 0 || !('decision' in parsed) ? { civ, regent: true } : parsed.decision
        late.push({ due: world.tick + 1 + (asked % 5), decision })
      }
    }
    expect(asked).toBeGreaterThan(50)
    expect(worldHash(replay(config, log, 600))).toBe(worldHash(world))
  })
})
