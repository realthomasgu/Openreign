import { balance } from '../config.ts'
import { type Frame, emit, held } from '../frame.ts'
import type { Civ } from '../types.ts'
import { measure } from './census.ts'

export function reseat(f: Frame, civ: Civ) {
  const { world } = f
  if (!civ.alive) return
  let best = -1
  let bestScore = -1
  for (const id of held(f, civ.id)) {
    const p = world.provinces[id]
    const score = p.population + (p.occupier < 0 ? 1e9 : 0)
    if (score > bestScore) {
      best = id
      bestScore = score
    }
  }
  if (best < 0) return
  civ.capital = best
  civ.legitimacy = Math.max(0, civ.legitimacy - 0.15)
  measure(f, civ)
  emit(f, 'capital', 1, [civ.id], best, `${civ.name} moves its court to ${world.map.cells[best].name}`)
}

// hands a province to a civ, or to no one with -1
export function take(f: Frame, id: number, civ: number) {
  const { world } = f
  const p = world.provinces[id]
  const old = p.owner
  p.owner = civ
  p.occupier = -1
  p.siege = 0
  p.heldSince = world.tick
  let nearest = 5
  for (const n of f.links[id]) {
    if (world.provinces[n].owner === civ) nearest = Math.min(nearest, world.provinces[n].remote + 1)
  }
  p.remote = nearest
  f.stale = true
  if (old >= 0 && world.civs[old].capital === id) reseat(f, world.civs[old])
}

export function colonyCost(civ: Civ): number {
  return balance.colonyCost + 12 * civ.stats.provinces
}

export function colonise(f: Frame, civ: Civ, id: number): boolean {
  const { world } = f
  const p = world.provinces[id]
  const cost = colonyCost(civ)
  if (!world.map.cells[id].land || p.owner !== -1 || civ.treasury < cost) return false
  if (!f.links[id].some((n) => world.provinces[n].owner === civ.id)) return false
  civ.treasury -= cost
  take(f, id, civ.id)
  p.unrest = 0.2
  civ.stats.provinces++
  emit(f, 'colony', 0, [civ.id], id, `${civ.name} settles ${world.map.cells[id].name}`)
  return true
}
