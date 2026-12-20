import type { Bonus, Branch, Civ } from './types.ts'

export type Tech = { id: string; name: string; era: number; branch: Branch; gives: Partial<Bonus> }

// two techs per branch per era, in order
const tree: Record<Branch, [string, Partial<Bonus>][]> = {
  farming: [
    ['Irrigation', { food: 0.15 }],
    ['Animal Husbandry', { food: 0.1, growth: 0.1 }],
    ['Iron Plough', { food: 0.2 }],
    ['Granaries', { food: 0.15, growth: 0.1 }],
    ['Crop Rotation', { food: 0.25 }],
    ['Aqueducts', { food: 0.15, growth: 0.15 }],
    ['Heavy Plough', { food: 0.3 }],
    ['Windmills', { food: 0.25, materials: 0.15 }],
    ['Seed Drill', { food: 0.5 }],
    ['Fertiliser', { food: 0.6 }],
    ['Mechanised Farming', { food: 1 }],
    ['Refrigeration', { food: 0.6, growth: 0.15 }],
    ['Antibiotics', { food: 0.4, growth: 0.5 }],
    ['Green Revolution', { food: 1.6 }],
  ],
  trade: [
    ['Pottery', { wealth: 0.1 }],
    ['Sailing', { wealth: 0.05, trade: 0.25 }],
    ['Coinage', { wealth: 0.1, trade: 0.25 }],
    ['Road Building', { wealth: 0.05, move: 0.25 }],
    ['Marketplaces', { wealth: 0.15 }],
    ['Harbours', { wealth: 0.1, trade: 0.5 }],
    ['Guilds', { wealth: 0.15, materials: 0.2 }],
    ['Banking', { wealth: 0.2, trade: 0.5 }],
    ['Trading Companies', { wealth: 0.25, trade: 1 }],
    ['Steam Power', { wealth: 0.3, materials: 0.6 }],
    ['Railways', { wealth: 0.35, rail: 1 }],
    ['Electricity', { wealth: 0.4, materials: 0.6, research: 0.3 }],
    ['Jet Engines', { wealth: 0.3, trade: 1, air: 3 }],
    ['Computers', { wealth: 0.5, research: 0.8 }],
  ],
  statecraft: [
    ['Writing', { admin: 0.2, research: 0.2 }],
    ['Kingship', { admin: 0.3 }],
    ['Law Codes', { admin: 0.4 }],
    ['Bureaucracy', { admin: 0.5 }],
    ['Philosophy', { admin: 0.3, research: 0.3 }],
    ['Civil Service', { admin: 0.7 }],
    ['Feudalism', { admin: 0.5, defence: 0.2 }],
    ['Universities', { admin: 0.4, research: 0.4 }],
    ['Printing Press', { admin: 0.7, research: 0.5 }],
    ['Nationalism', { admin: 1, army: 0.3 }],
    ['Telegraph', { admin: 1.2, research: 0.2 }],
    ['Mass Media', { admin: 1 }],
    ['Welfare State', { admin: 1, growth: 0.2 }],
    ['Satellites', { admin: 1, research: 0.5 }],
  ],
  war: [
    ['Bronze Weapons', { army: 0.25 }],
    ['Chariots', { army: 0.2 }],
    ['Iron Weapons', { army: 0.35 }],
    ['Siegecraft', { army: 0.1, siege: 0.6 }],
    ['Legions', { army: 0.4 }],
    ['Fortification', { army: 0.1, defence: 0.5 }],
    ['Stirrups', { army: 0.4 }],
    ['Gunpowder', { army: 0.5, siege: 0.6 }],
    ['Muskets', { army: 0.8 }],
    ['Artillery', { army: 0.7, siege: 1 }],
    ['Combustion Engine', { army: 1.2, oil: 1 }],
    ['Flight', { army: 0.4, air: 4 }],
    ['Fission', { fission: 1 }],
    ['Rocketry', { army: 0.6, rocketry: 1 }],
  ],
}

export const branches = Object.keys(tree) as Branch[]

export const techs: Tech[] = branches.flatMap((branch) =>
  tree[branch].map(([name, gives], i) => ({
    id: name.toLowerCase().replaceAll(' ', '_'),
    name,
    era: i >> 1,
    branch,
    gives,
  })),
)

export const techById = new Map(techs.map((t) => [t.id, t]))

export function noBonus(): Bonus {
  return {
    food: 0,
    wealth: 0,
    materials: 0,
    research: 0,
    admin: 0,
    army: 0,
    defence: 0,
    siege: 0,
    growth: 0,
    trade: 0,
    move: 0,
    air: 0,
    rail: 0,
    oil: 0,
    fission: 0,
    rocketry: 0,
  }
}

export function learn(civ: Civ, id: string) {
  civ.techs.push(id)
  const gives = techById.get(id)!.gives
  for (const key of Object.keys(gives) as (keyof Bonus)[]) {
    civ.bonus[key] = Math.round((civ.bonus[key] + gives[key]!) * 100) / 100
  }
}

// the latest era in which the civ holds a tech
export function eraOf(civ: Civ): number {
  let era = 0
  for (const id of civ.techs) era = Math.max(era, techById.get(id)!.era)
  return era
}

// next in each branch, held back until the civ knows five techs of the era before
export function open(civ: Civ): Tech[] {
  const known = new Set(civ.techs)
  const perEra = [0, 0, 0, 0, 0, 0, 0]
  for (const id of civ.techs) perEra[techById.get(id)!.era]++
  const out: Tech[] = []
  for (const branch of branches) {
    const next = techs.find((t) => t.branch === branch && !known.has(t.id))
    if (next && (next.era === 0 || perEra[next.era - 1] >= 5)) out.push(next)
  }
  return out
}
