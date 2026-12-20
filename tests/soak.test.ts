import { expect, test } from 'vitest'
import { leadChanges, makeWorld, run } from './helpers.ts'

const seeds = Array.from({ length: 20 }, (_, i) => `soak${i + 1}`)

test('20 regent worlds run 1,000 years and their histories vary', () => {
  let leadChanged = 0
  let successors = 0
  let slowest = 0
  const wars: number[] = []
  for (const seed of seeds) {
    const world = makeWorld(seed)
    const started = performance.now()
    const history = run(world, 1000)
    slowest = Math.max(slowest, performance.now() - started)
    if (leadChanges(history) > 0) leadChanged++
    if (world.civs.length > 8) successors++
    wars.push(history.events.filter((e) => e.type === 'war' && e.weight === 3).length)
    expect(world.civs.some((c) => c.alive)).toBe(true)
  }
  expect(slowest).toBeLessThan(60000)
  expect(leadChanged).toBeGreaterThan(10)
  expect(successors).toBeGreaterThan(10)
  expect(Math.max(...wars)).toBeGreaterThan(Math.min(...wars) * 2)
}, 120000)

test('modern starts arm, and some hold the bomb back', () => {
  let armed = 0
  let struck = 0
  let standoff = 0
  for (const seed of seeds) {
    const world = makeWorld(seed, { startEra: 5 })
    run(world, 350)
    const powers = world.civs.filter((c) => c.alive && c.nuclear.warheads > 0).length
    if (powers >= 2) armed++
    if (world.strikes > 0) struck++
    else if (powers >= 2) standoff++
  }
  expect(armed).toBeGreaterThan(10)
  expect(struck).toBeGreaterThan(0)
  expect(standoff).toBeGreaterThan(0)
}, 120000)

test('a world without nuclear weapons stays without them', () => {
  const world = makeWorld('disarmed', { startEra: 6, nuclear: false })
  const history = run(world, 150)
  expect(world.strikes).toBe(0)
  expect(world.civs.every((c) => c.nuclear.warheads === 0 && c.nuclear.programme < 0)).toBe(true)
  expect(history.events.some((e) => e.type === 'nuclear_test')).toBe(false)
})
