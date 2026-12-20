import { expect, test } from 'vitest'
import { makeRng } from '../src/engine/rng.ts'

test('same seed gives the same stream', () => {
  const a = makeRng('atlas')
  const b = makeRng('atlas')
  for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next())
})

test('different seeds diverge', () => {
  const a = makeRng('atlas')
  const b = makeRng('atlat')
  const same = Array.from({ length: 20 }, () => a.next() === b.next())
  expect(same.filter(Boolean).length).toBeLessThan(2)
})

test('a saved state resumes the stream', () => {
  const a = makeRng('atlas')
  for (let i = 0; i < 10; i++) a.next()
  const b = makeRng(JSON.parse(JSON.stringify(a.state)))
  for (let i = 0; i < 50; i++) expect(b.next()).toBe(a.next())
})

test('values stay in range and spread out', () => {
  const rng = makeRng('spread')
  const buckets = new Array(10).fill(0)
  for (let i = 0; i < 10000; i++) {
    const v = rng.next()
    expect(v).toBeGreaterThanOrEqual(0)
    expect(v).toBeLessThan(1)
    buckets[Math.floor(v * 10)]++
  }
  for (const n of buckets) expect(n).toBeGreaterThan(850)
  expect(rng.int(1)).toBe(0)
})
