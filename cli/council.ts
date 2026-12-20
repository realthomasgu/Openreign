import { parseArgs } from 'node:util'
import { brief } from '../src/ai/briefing.ts'
import { type Memory, remember } from '../src/ai/memory.ts'
import { openaiCompatible } from '../src/ai/providers/openaiCompatible.ts'
import { parseCouncil } from '../src/ai/schema.ts'
import { defaultConfig, defaultRules } from '../src/engine/config.ts'
import { step } from '../src/engine/step.ts'
import { generateWorld } from '../src/worldgen/index.ts'

// runs councils for one world against an OpenAI-compatible server and prints what came back
const { values } = parseArgs({
  options: {
    base: { type: 'string', default: 'http://localhost:11434/v1' },
    model: { type: 'string', default: 'qwen2.5:3b' },
    key: { type: 'string', default: process.env.OPENREIGN_KEY ?? '' },
    seed: { type: 'string', default: '1' },
    years: { type: 'string', default: '150' },
    calls: { type: 'string', default: '4' },
    size: { type: 'string', default: 'small' },
    show: { type: 'boolean', default: false },
  },
})

const world = generateWorld({ ...defaultConfig, seed: values.seed, rules: { ...defaultRules } })
const memories: Memory[] = []
for (let i = 0; i < Number(values.years) * 4; i++) remember(memories, world, step(world).events)

const provider = openaiCompatible(values.base, values.key, values.model)
const civs = world.civs.filter((c) => c.alive).slice(0, Number(values.calls))
let good = 0
let total = 0
for (const civ of civs) {
  const b = brief(world, civ, memories[civ.id], values.size === 'large' ? 'large' : 'small')
  if (values.show) console.log(`${b.system}\n\n${b.user}\n`)
  const started = performance.now()
  const text = await provider.complete({ system: b.system, user: b.user, schema: b.schema, maxTokens: 800 })
  const seconds = (performance.now() - started) / 1000
  total += seconds
  const parsed = parseCouncil(civ.id, b.types, text)
  if ('decision' in parsed) good++
  console.log(`${civ.name}: ${seconds.toFixed(1)} s, ${'decision' in parsed ? 'valid' : `invalid (${parsed.error})`}`)
  console.log(JSON.stringify('decision' in parsed ? parsed.decision : text, null, 1).slice(0, 1200), '\n')
}
console.log(`${values.model}: ${good}/${civs.length} valid, ${(total / civs.length).toFixed(1)} s a call`)
