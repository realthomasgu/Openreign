import type { EventType } from '../engine/types.ts'

export const groups: Record<string, EventType[]> = {
  War: [
    'war',
    'peace',
    'battle',
    'siege',
    'conquest',
    'fall',
    'air',
    'nuclear_test',
    'nuclear_strike',
    'nuclear_winter',
  ],
  Diplomacy: ['treaty', 'betrayal', 'tribute', 'gift'],
  Realm: ['revolt', 'secession', 'collapse', 'civil_war', 'ruler', 'coup', 'reform', 'capital', 'colony', 'dropped'],
  World: ['plague', 'drought', 'flood', 'earthquake', 'golden_age', 'prophet', 'discovery', 'tech', 'era'],
}
export const groupNames = Object.keys(groups)
export const groupOf = new Map(groupNames.flatMap((name) => groups[name].map((type) => [type, name] as const)))
