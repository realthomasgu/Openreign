import { describe, expect, it } from 'vitest'
import { brief } from '../src/ai/briefing.ts'
import type { Provider } from '../src/ai/provider.ts'
import { makeScheduler } from '../src/ai/scheduler.ts'
import type { Decision } from '../src/engine/types.ts'
import { makeWorld } from './helpers.ts'

const good = JSON.stringify({
  rationale: 'Hold fast.',
  budget: { military: 30, infrastructure: 30, research: 30, reserves: 10 },
  stances: [],
  goals: [],
  actions: [],
})

function council(answers: string[]) {
  const world = makeWorld('sched-1')
  const asks = world.civs.slice(0, 2).map((civ) => ({ ...brief(world, civ, undefined, 'small'), civ: civ.id, tick: 0, ai: 'fake' }))
  let calls = 0
  const provider: Provider = { serial: true, complete: async () => answers[calls++ % answers.length] }
  return new Promise<{ decisions: Decision[]; calls: number }>((resolve) => {
    const decisions: Decision[] = []
    const scheduler = makeScheduler({
      provider: () => provider,
      deliver: (d) => {
        decisions.push(d)
        if (decisions.length === asks.length) resolve({ decisions, calls })
      },
      busy: () => {},
      failed: () => {},
    })
    for (const ask of asks) scheduler.ask(ask)
  })
}

describe('scheduler', () => {
  it('passes a good answer through', async () => {
    const { decisions, calls } = await council([good])
    expect(calls).toBe(2)
    expect(decisions.every((d) => d.rationale === 'Hold fast.' && !d.regent)).toBe(true)
  })

  it('retries once, then lets the regent rule', async () => {
    const { decisions, calls } = await council(['no', 'still no'])
    expect(calls).toBe(4)
    expect(decisions.every((d) => d.regent)).toBe(true)
    expect(decisions[0].note).toContain('model failed')
  })

  it('accepts a good answer on the retry', async () => {
    const { decisions } = await council(['{"oops": 1}', good])
    expect(decisions.every((d) => !d.regent)).toBe(true)
  })
})
