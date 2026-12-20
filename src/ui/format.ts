import type { World } from '../engine/types.ts'

const seasons = ['Spring', 'Summer', 'Autumn', 'Winter']

export function yearOf(world: World, tick = world.tick): number {
  return world.config.rules.startYear + Math.floor(tick / 4)
}

export function seasonOf(tick: number): string {
  return seasons[tick % 4]
}

// 1,240 then 12.4k then 3.2M
export function num(value: number): string {
  const n = Math.abs(value)
  if (n >= 1e6) return `${(value / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`
  if (n >= 1e4) return `${(value / 1e3).toFixed(n >= 1e5 ? 0 : 1)}k`
  return Math.round(value).toLocaleString('en')
}

export function pct(share: number): string {
  return `${Math.round(share * 100)}%`
}

export function title(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1).replaceAll('_', ' ')
}
