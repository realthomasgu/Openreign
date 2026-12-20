import { z } from 'zod'
import { type WorldConfig, engineVersion } from '../engine/config.ts'
import type { Entry } from './replay.ts'

export type ReplayFile = { kind: 'replay'; engine: number; name: string; config: WorldConfig; log: Entry[]; tick: number }
export type ScenarioFile = { kind: 'scenario'; engine: number; config: WorldConfig }
// every save in the browser, from Settings
export type BundleFile = { kind: 'bundle'; engine: number; saves: ReplayFile[] }
export type OpenreignFile = ReplayFile | ScenarioFile | BundleFile

const int = z.number().int()
const unit = z.number().min(0).max(1)
const scale = z.number().min(0.1).max(5)

const personality = z.object({
  aggression: unit,
  expansionism: unit,
  honour: unit,
  greed: unit,
  piety: unit,
  xenophobia: unit,
  risk: unit,
  patience: unit,
})

const realm = z.object({
  name: z.string().max(40).optional(),
  colour: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  government: z.enum(['tribal', 'monarchy', 'republic', 'theocracy', 'empire']).optional(),
  personality: personality.optional(),
  prompt: z.string().max(600).optional(),
  ai: z.enum(['regent', 'webllm', 'chrome', 'openrouter', 'custom']).optional(),
})

const rules = z.object({
  startEra: int.min(0).max(6),
  startYear: int.min(-10000).max(10000),
  endYear: int.min(-9990).max(20000),
  shocks: z.number().min(0).max(5),
  warCost: scale,
  techSpeed: scale,
  rebellion: z.number().min(0).max(5),
  adminCost: scale,
  tradeYield: z.number().min(0).max(5),
  lifespan: scale,
  colonisation: scale,
  nuclear: z.boolean(),
  winterThreshold: z.number().min(1).max(100),
})

export const configSchema = z.object({
  seed: z.string().trim().min(1).max(60),
  mapSize: z.enum(['small', 'medium', 'large']),
  provinces: int.min(300).max(1500),
  landRatio: z.number().min(0.15).max(0.7),
  continents: int.min(1).max(8),
  climate: z.enum(['cold', 'temperate', 'hot']),
  resources: z.number().min(0.25).max(3),
  civs: int.min(2).max(16),
  placement: z.enum(['spread', 'clustered']),
  councilYears: int.min(0).max(50),
  rules: rules.refine((r) => r.endYear > r.startYear, 'the end year comes before the start'),
  realms: z.array(realm).max(16).default([]),
})

// the engine checks each action against the world, so the log needs only the right shape
const decision = z.object({
  civ: int.min(0),
  regent: z.boolean().optional(),
  budget: z
    .object({ military: z.number(), infrastructure: z.number(), research: z.number(), reserves: z.number() })
    .optional(),
  stances: z.record(z.string(), z.enum(['ally', 'friendly', 'neutral', 'rival', 'enemy'])).optional(),
  goals: z.array(z.string().max(200)).max(5).optional(),
  actions: z.array(z.looseObject({ type: z.string() })).max(5).optional(),
  message: z.string().max(400).optional(),
  rationale: z.string().max(800).optional(),
  note: z.string().max(400).optional(),
})

const entry = z.object({ tick: int.min(0), civ: int.min(0), ai: z.string().max(20).optional(), decision: decision.optional() })

const replaySchema = z.object({
  kind: z.literal('replay'),
  engine: int,
  name: z.string().max(80),
  config: configSchema,
  log: z.array(entry),
  tick: int.min(0),
})

const fileSchema = z.discriminatedUnion('kind', [
  replaySchema,
  z.object({ kind: z.literal('scenario'), engine: int, config: configSchema }),
  z.object({ kind: z.literal('bundle'), engine: int, saves: z.array(replaySchema).max(1000) }),
])

export function scenarioOf(config: WorldConfig): ScenarioFile {
  return { kind: 'scenario', engine: engineVersion, config }
}

export function packScenario(file: ScenarioFile): Blob {
  return new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' })
}

export function packReplay(file: ReplayFile | BundleFile): Promise<Blob> {
  const zipped = new Blob([JSON.stringify(file)]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Response(zipped).blob()
}

// takes a replay, a scenario or a bundle, gzipped or plain
export async function readFile(blob: Blob): Promise<OpenreignFile> {
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer())
  const text =
    head[0] === 0x1f && head[1] === 0x8b
      ? await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text()
      : await blob.text()
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('This file is not a world Openreign can read.')
  }
  const result = fileSchema.safeParse(raw)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new Error(`This file is not a world Openreign can read (${issue.path.join('.') || 'file'}: ${issue.message}).`)
  }
  return result.data as OpenreignFile
}

export function fileName(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'world'
}
