import type { Biome } from '../engine/types.ts'

export const paper = '#efe7d3'
export const ink = '#2a2620'
export const riverBlue = '#6f95a8'

export const biomeColours: Record<Biome, string> = {
  ocean: '#bfd0d0',
  coast: '#cfdcd8',
  plains: '#dcd8a9',
  forest: '#adbd8d',
  hills: '#cfbf95',
  mountains: '#b7a68e',
  desert: '#ead9ad',
  steppe: '#d8cd98',
  tundra: '#dadccf',
  marsh: '#a7bfa6',
}

export function shade(hex: string, factor: number): string {
  const n = parseInt(hex.slice(1), 16)
  const part = (shift: number) => Math.min(255, Math.round(((n >> shift) & 255) * factor))
  return `rgb(${part(16)},${part(8)},${part(0)})`
}
