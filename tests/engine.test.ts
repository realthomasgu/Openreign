import { expect, test } from 'vitest'
import { hostile, makeFrame } from '../src/engine/frame.ts'
import { worldHash } from '../src/engine/history.ts'
import { step } from '../src/engine/step.ts'
import { techs } from '../src/engine/techs.ts'
import type { World } from '../src/engine/types.ts'
import { makeWorld, run } from './helpers.ts'

function problems(world: World): string[] {
  const out: string[] = []
  const bad = (what: string) => out.push(`tick ${world.tick}: ${what}`)
  const { civs, provinces } = world
  const alive = (id: number) => civs[id]?.alive === true
  const f = makeFrame(world)

  for (const id of world.map.land) {
    const p = provinces[id]
    if (!(p.population >= 0)) bad(`population ${p.population} in ${id}`)
    if (!(p.unrest >= 0 && p.unrest <= 1)) bad(`unrest ${p.unrest}`)
    if (!(p.fallout >= 0 && p.fallout <= 1)) bad(`fallout ${p.fallout}`)
    if (p.owner !== -1 && !alive(p.owner)) bad(`province ${id} owned by dead civ ${p.owner}`)
    if (p.occupier !== -1 && (p.owner < 0 || !alive(p.occupier) || !hostile(f, p.owner, p.occupier))) {
      bad(`province ${id} occupied by ${p.occupier} with no war on ${p.owner}`)
    }
    for (const level of Object.values(p.buildings)) if (!(level >= 0)) bad(`building level ${level}`)
  }
  for (const civ of civs) {
    if (!civ.alive) continue
    const numbers = [civ.treasury, civ.muster, civ.works, civ.research.progress, civ.stats.revenue, civ.stats.power]
    if (numbers.some((n) => !Number.isFinite(n))) bad(`${civ.name} has a broken number: ${numbers}`)
    if (civ.muster < 0 || civ.works < 0) bad(`${civ.name} pools below zero`)
    if (Math.abs(civ.treasury) > 1000 + Math.abs(civ.stats.revenue) * 45)
      bad(`${civ.name} treasury ${civ.treasury} out of bounds`)
    for (const key of ['stability', 'legitimacy', 'exhaustion'] as const) {
      if (!(civ[key] >= 0 && civ[key] <= 1)) bad(`${civ.name} ${key} ${civ[key]}`)
    }
    const b = civ.policy.budget
    if (b.military + b.infrastructure + b.research + b.reserves !== 100) bad(`${civ.name} budget does not sum to 100`)
    if (provinces[civ.capital].owner !== civ.id) bad(`${civ.name} does not hold its capital`)
    if (civ.nuclear.warheads < 0) bad(`${civ.name} warheads below zero`)
  }
  for (const army of world.armies) {
    if (!world.map.cells[army.province]?.land) bad(`army ${army.id} off the land`)
    if (!(army.strength > 0) || !(army.morale >= 0 && army.morale <= 1))
      bad(`army ${army.id} strength or morale broken`)
    if (army.owner >= 0 ? !alive(army.owner) : !alive(army.against)) bad(`army ${army.id} has no living master`)
  }
  for (const wing of world.wings) {
    if (!alive(wing.owner) || provinces[wing.base].owner !== wing.owner) bad(`wing ${wing.id} has no base`)
  }
  for (const t of world.treaties) {
    if (!alive(t.parties[0]) || !alive(t.parties[1]) || t.parties[0] === t.parties[1])
      bad(`treaty ${t.id} has a missing party`)
  }
  for (const war of world.wars) {
    if (war.attackers.length === 0 || war.defenders.length === 0) bad(`${war.name} has an empty side`)
    if (![...war.attackers, ...war.defenders].every(alive)) bad(`${war.name} has a dead member`)
    if (!(war.score >= -100 && war.score <= 100)) bad(`${war.name} score ${war.score}`)
  }
  for (const p of world.proposals) if (!alive(p.from) || !alive(p.to)) bad(`proposal ${p.id} has a missing party`)
  return out
}

test('tech tree has eight techs per era and unique ids', () => {
  expect(techs.length).toBe(56)
  expect(new Set(techs.map((t) => t.id)).size).toBe(56)
  for (let era = 0; era < 7; era++) expect(techs.filter((t) => t.era === era).length).toBe(8)
})

test('same seed gives the same history', () => {
  const [a, b] = [makeWorld('twin'), makeWorld('twin')]
  const [first, second] = [run(a, 150), run(b, 150)]
  expect(worldHash(a)).toBe(worldHash(b))
  expect(JSON.stringify(first.events)).toBe(JSON.stringify(second.events))
  const other = makeWorld('other')
  run(other, 150)
  expect(worldHash(other)).not.toBe(worldHash(a))
})

test('a saved world resumes on the same path', () => {
  const straight = makeWorld('resume', { startEra: 3 })
  run(straight, 120)
  const first = makeWorld('resume', { startEra: 3 })
  run(first, 60)
  const loaded: World = JSON.parse(JSON.stringify(first))
  run(loaded, 60)
  expect(worldHash(loaded)).toBe(worldHash(straight))
})

test('a decision log replays to the same world', () => {
  const log = {
    40: [
      {
        civ: 0,
        budget: { military: 70, infrastructure: 10, research: 10, reserves: 10 },
        actions: [{ type: 'declare_war' as const, target: 1 }],
      },
    ],
    44: [{ civ: 1, actions: [{ type: 'sue_for_peace' as const, target: 0 }], message: 'Enough blood.' }],
  }
  const [a, b] = [makeWorld('replay'), makeWorld('replay')]
  const [first] = [run(a, 40, undefined, log), run(b, 40, undefined, log)]
  expect(worldHash(a)).toBe(worldHash(b))
  expect(first.events.some((e) => e.type === 'war' && e.tick === 40 && e.actors[0] === 0 && e.actors[1] === 1)).toBe(
    true,
  )
  const plain = makeWorld('replay')
  run(plain, 40)
  expect(worldHash(plain)).not.toBe(worldHash(a))
})

test('councils are asked for and illegal actions dropped', () => {
  const world = makeWorld('council')
  world.civs[2].ai = 'some-model'
  const asked: number[] = []
  for (let i = 0; i < 80; i++) asked.push(...step(world).councils)
  expect(asked).toEqual([2])

  const before = world.civs[2].policy.budget.military
  const { events } = step(world, [
    {
      civ: 2,
      budget: { military: 5, infrastructure: 5, research: 5, reserves: 5 },
      goals: ['one', 'two', 'three', 'four'],
      actions: [
        { type: 'nuclear_strike', province: world.civs[0].capital },
        { type: 'declare_war', target: 2 },
        { type: 'set_tax', rate: 9 },
      ],
    },
  ])
  const civ = world.civs[2]
  expect(events.filter((e) => e.type === 'dropped').length).toBe(2)
  expect(civ.policy.budget).toEqual({ military: 25, infrastructure: 25, research: 25, reserves: 25 })
  expect(before).not.toBe(5)
  expect(civ.policy.goals.length).toBe(3)
  expect(civ.policy.tax).toBe(0.6)
  expect(civ.nuclear.warheads).toBe(0)
  expect(civ.council.asked).toBe(false)
})

test('state stays sound through war, collapse and the bomb', () => {
  const found: string[] = []
  const check = (world: World) => {
    if (world.tick % 4 === 0 && found.length < 10) found.push(...problems(world))
  }
  for (const seed of ['a', 'b', 'c']) run(makeWorld(seed), 500, check)
  for (const seed of ['d', 'e']) run(makeWorld(seed, { startEra: 5 }), 350, check)
  run(
    makeWorld('f', { startEra: 6, shocks: 3, rebellion: 2 }, { civs: 16, provinces: 300, mapSize: 'small' }),
    200,
    check,
  )
  expect(found).toEqual([])
})
