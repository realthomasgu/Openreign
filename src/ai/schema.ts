import { z } from 'zod'
import type { Action, Civ, Decision, Stance, TreatyType, World } from '../engine/types.ts'

const treaties = ['trade', 'non_aggression', 'alliance', 'coalition', 'vassalage', 'arms_limit'] as const
const stances = ['ally', 'friendly', 'neutral', 'rival', 'enemy'] as const
const branches = ['farming', 'trade', 'statecraft', 'war'] as const
const doctrines = ['no_first_use', 'retaliate', 'first_strike'] as const

const common = [
  'declare_war',
  'propose_treaty',
  'respond_proposal',
  'break_treaty',
  'sue_for_peace',
  'demand_tribute',
  'send_gift',
  'focus_research',
  'set_tax',
  'move_capital',
] as const
const nuclear = ['start_nuclear_programme', 'set_nuclear_doctrine', 'nuclear_strike'] as const

export type ActionType = (typeof common)[number] | (typeof nuclear)[number]

export function actionsFor(world: World, civ: Civ): ActionType[] {
  return world.config.rules.nuclear && civ.bonus.fission ? [...common, ...nuclear] : [...common]
}

// flat, so small models and grammar decoders cope with it
export function councilSchema(types: ActionType[]) {
  const action = z.object({
    type: z.enum(types as [ActionType, ...ActionType[]]),
    target: z.number().int().optional().describe('civ id'),
    treaty: z.enum(treaties).optional(),
    against: z.number().int().optional().describe('civ id, for a coalition'),
    proposal: z.number().int().optional().describe('proposal id'),
    accept: z.boolean().optional(),
    amount: z.number().optional().describe('gold'),
    branch: z.enum(branches).optional(),
    rate: z.number().optional().describe('tax from 0.1 to 0.6'),
    province: z.number().int().optional().describe('province id'),
    doctrine: z.enum(doctrines).optional(),
  })
  return z.object({
    rationale: z.string().describe('up to 60 words'),
    budget: z.object({
      military: z.number(),
      infrastructure: z.number(),
      research: z.number(),
      reserves: z.number(),
    }),
    stances: z.array(z.object({ civ: z.number().int(), stance: z.enum(stances) })).max(12),
    goals: z.array(z.string()).max(3),
    actions: z.array(action).max(3),
    message: z.string().optional().describe('one in-character line, up to 40 words'),
  })
}

export type CouncilAnswer = z.infer<ReturnType<typeof councilSchema>>
type Flat = CouncilAnswer['actions'][number]

export function jsonSchemaFor(types: ActionType[]): Record<string, unknown> {
  return z.toJSONSchema(councilSchema(types), { target: 'draft-07' }) as Record<string, unknown>
}

function words(text: string, limit: number): string {
  const parts = text.trim().split(/\s+/)
  return parts.length > limit ? `${parts.slice(0, limit).join(' ')}…` : parts.join(' ')
}

function toAction(a: Flat): Action | null {
  const has = (v: unknown) => v !== undefined && v !== null
  switch (a.type) {
    case 'declare_war':
    case 'sue_for_peace':
    case 'demand_tribute':
      return has(a.target) ? { type: a.type, target: a.target! } : null
    case 'propose_treaty':
      return has(a.target) && a.treaty
        ? { type: a.type, target: a.target!, treaty: a.treaty as TreatyType, against: a.against }
        : null
    case 'break_treaty':
      return has(a.target) && a.treaty ? { type: a.type, target: a.target!, treaty: a.treaty as TreatyType } : null
    case 'respond_proposal':
      return has(a.proposal) && has(a.accept) ? { type: a.type, proposal: a.proposal!, accept: a.accept! } : null
    case 'send_gift':
      return has(a.target) && has(a.amount) ? { type: a.type, target: a.target!, amount: a.amount! } : null
    case 'focus_research':
      return a.branch ? { type: a.type, branch: a.branch } : null
    case 'set_tax':
      return has(a.rate) ? { type: a.type, rate: a.rate! > 1 ? a.rate! / 100 : a.rate! } : null
    case 'move_capital':
    case 'nuclear_strike':
      return has(a.province) ? { type: a.type, province: a.province! } : null
    case 'start_nuclear_programme':
      return { type: a.type }
    case 'set_nuclear_doctrine':
      return a.doctrine ? { type: a.type, doctrine: a.doctrine } : null
  }
}

// model text to JSON. Strips reasoning blocks and code fences.
export function extractJson(text: string): unknown {
  const bare = text.replace(/<think>[\s\S]*?<\/think>/g, '')
  const start = bare.indexOf('{')
  const end = bare.lastIndexOf('}')
  if (start < 0 || end < start) throw new Error('no JSON object in the answer')
  return JSON.parse(bare.slice(start, end + 1))
}

export type Parsed = { decision: Decision } | { error: string }

export function parseCouncil(civ: number, types: ActionType[], text: string): Parsed {
  let raw: unknown
  try {
    raw = extractJson(text)
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'unreadable answer' }
  }
  const result = councilSchema(types).safeParse(raw)
  if (!result.success) {
    const issue = result.error.issues[0]
    return { error: `${issue.path.join('.') || 'answer'}: ${issue.message}` }
  }
  const a = result.data
  const actions: Action[] = []
  const skipped: string[] = []
  for (const flat of a.actions) {
    const action = toAction(flat)
    if (action) actions.push(action)
    else skipped.push(flat.type)
  }
  const stanceMap: Record<number, Stance> = {}
  for (const s of a.stances) stanceMap[s.civ] = s.stance
  const decision: Decision = {
    civ,
    budget: a.budget,
    stances: stanceMap,
    goals: a.goals.map((g) => words(g, 12)),
    actions,
    rationale: words(a.rationale, 60),
  }
  if (a.message?.trim()) decision.message = words(a.message, 40)
  if (skipped.length) decision.note = `Missing fields, skipped: ${skipped.join(', ')}`
  return { decision }
}
