import type { Decision } from '../engine/types.ts'
import type { Ask } from '../worker/protocol.ts'
import type { Provider } from './provider.ts'
import { parseCouncil } from './schema.ts'

const timeout = 90_000
const parallel = 4
const maxTokens = 800

type Queue = { running: number; waiting: Ask[] }

export type Scheduler = { ask(ask: Ask): void; clear(): void }

export type Hooks = {
  provider(ai: string): Provider | null
  deliver(decision: Decision): void
  busy(civ: number, on: boolean): void
  failed(error: string): void
}

function reason(e: unknown): string {
  if (e instanceof DOMException && e.name === 'AbortError') return 'the model took too long'
  return e instanceof Error ? e.message : String(e)
}

// one retry on a bad answer, then the regent rules until the next council
async function hold(provider: Provider, ask: Ask, hooks: Hooks): Promise<Decision> {
  let error = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    const user = attempt === 0 ? ask.user : `${ask.user}\n\nYour last answer was rejected (${error}). Reply with the JSON object alone.`
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), timeout)
    try {
      const started = performance.now()
      const text = await provider.complete({ system: ask.system, user, schema: ask.schema, maxTokens, signal: abort.signal })
      const parsed = parseCouncil(ask.civ, ask.types, text)
      if ('decision' in parsed) {
        const seconds = (performance.now() - started) / 1000
        parsed.decision.note = [parsed.decision.note, `${seconds.toFixed(1)} s`].filter(Boolean).join('. ')
        return parsed.decision
      }
      error = parsed.error
    } catch (e) {
      error = reason(e)
      hooks.failed(error)
    } finally {
      clearTimeout(timer)
    }
  }
  return { civ: ask.civ, regent: true, note: `The regent ruled because the model failed: ${error}` }
}

export function makeScheduler(hooks: Hooks): Scheduler {
  const queues = new Map<string, Queue>()
  let era = 0

  function pump(ai: string) {
    const queue = queues.get(ai)
    const provider = hooks.provider(ai)
    if (!queue) return
    while (queue.waiting.length && (!provider || queue.running < (provider.serial ? 1 : parallel))) {
      const ask = queue.waiting.shift()!
      if (!provider) {
        hooks.deliver({ civ: ask.civ, regent: true, note: 'The regent ruled because no model is connected.' })
        continue
      }
      const mine = era
      queue.running++
      hooks.busy(ask.civ, true)
      hold(provider, ask, hooks).then((decision) => {
        hooks.busy(ask.civ, false)
        if (mine !== era) return
        queue.running--
        hooks.deliver(decision)
        pump(ai)
      })
    }
  }

  return {
    ask(ask) {
      let queue = queues.get(ask.ai)
      if (!queue) queues.set(ask.ai, (queue = { running: 0, waiting: [] }))
      queue.waiting.push(ask)
      pump(ask.ai)
    },
    // a new world drops what the old one asked
    clear() {
      era++
      queues.clear()
    },
  }
}
