import { expect, test } from 'vitest'
import { defaultConfig } from '../src/engine/config.ts'
import type { World } from '../src/engine/types.ts'
import { generateWorld } from '../src/worldgen/index.ts'

const seeds = Array.from({ length: 10 }, (_, i) => `seed${i + 1}`)
const worlds = seeds.map((seed) => generateWorld({ ...defaultConfig, seed }))

function reachable(world: World, from: number): Set<number> {
  const { cells } = world.map
  const seen = new Set([from])
  const stack = [from]
  while (stack.length > 0) {
    const at = cells[stack.pop()!]
    for (const n of [...at.neighbours, ...at.seaLanes]) {
      if (cells[n].land && !seen.has(n)) {
        seen.add(n)
        stack.push(n)
      }
    }
  }
  return seen
}

test('same seed and config give a byte-identical world', () => {
  const again = generateWorld({ ...defaultConfig, seed: seeds[0] })
  expect(JSON.stringify(again)).toBe(JSON.stringify(worlds[0]))
  expect(JSON.stringify(worlds[1])).not.toBe(JSON.stringify(worlds[0]))
})

test('each seed has two or more continents', () => {
  for (const world of worlds) {
    const least = Math.max(8, world.map.land.length * 0.05)
    expect(world.map.landmasses.filter((size) => size >= least).length).toBeGreaterThanOrEqual(2)
  }
})

test('land share follows the slider', () => {
  for (const world of worlds) {
    const share = world.map.land.length / world.map.cells.length
    expect(Math.abs(share - defaultConfig.landRatio)).toBeLessThan(0.01)
  }
})

test('eight civs get viable starts', () => {
  for (const world of worlds) {
    const { cells } = world.map
    expect(world.civs.length).toBe(8)
    expect(new Set(world.civs.map((c) => c.capital)).size).toBe(8)
    expect(new Set(world.civs.map((c) => c.name)).size).toBe(8)
    for (const civ of world.civs) {
      const held = world.provinces.filter((p) => p.owner === civ.id).length
      expect(held).toBeGreaterThanOrEqual(3)
      expect(cells[civ.capital].yields.food).toBeGreaterThanOrEqual(2)
      expect(world.provinces[civ.capital].population).toBeGreaterThan(0)
    }
  }
})

test('land is named, cultured, drained and connected', () => {
  for (const world of worlds) {
    const { cells, land } = world.map
    for (const id of land) {
      expect(cells[id].name).not.toBe('')
      expect(world.provinces[id].culture).toBeGreaterThanOrEqual(0)
      expect(cells[id].downstream).toBeGreaterThanOrEqual(0)
    }
    expect(reachable(world, land[0]).size).toBe(land.length)
  }
})

test('sea lanes run both ways between coastal provinces', () => {
  for (const world of worlds) {
    const { cells } = world.map
    for (const cell of cells) {
      for (const n of cell.seaLanes) {
        expect(cells[n].seaLanes).toContain(cell.id)
        expect(cell.coastal && cells[n].coastal).toBe(true)
      }
    }
  }
})

test('sliders at their limits still produce a world', () => {
  const small = generateWorld({ ...defaultConfig, mapSize: 'small', provinces: 300, civs: 16, placement: 'clustered' })
  expect(small.civs.length).toBe(16)
  const large = generateWorld({ ...defaultConfig, mapSize: 'large', provinces: 1500, landRatio: 0.6, continents: 6, climate: 'cold' })
  expect(large.civs.length).toBe(8)
  expect(reachable(large, large.map.land[0]).size).toBe(large.map.land.length)
})
