import { governments } from '../config.ts'
import { type Frame, clamp, emit, yearOf } from '../frame.ts'
import { personName } from '../names/language.ts'
import { personality, pickTraits } from '../setup.ts'
import type { Civ, Government } from '../types.ts'
import { civilWar } from './collapse.ts'

const titles: Record<Government, string> = {
  tribal: 'leads the tribes',
  monarchy: 'takes the throne',
  republic: 'wins the vote',
  theocracy: 'is anointed',
  empire: 'takes the purple',
}

function crown(f: Frame, civ: Civ, legitimacy: number) {
  const { world } = f
  const elder = civ.government === 'republic' || civ.government === 'theocracy'
  civ.ruler = {
    name: personName(world.cultures[civ.culture].language, f.rng, new Set([civ.ruler.name])),
    age: (elder ? 35 : 17) + f.rng.int(25),
    traits: pickTraits(f.rng),
    since: world.tick,
  }
  civ.legitimacy = clamp(legitimacy, 0, 0.95)
  // each ruler keeps some of the old court's temper
  const fresh = personality(f.rng)
  for (const key of Object.keys(fresh) as (keyof typeof fresh)[]) {
    civ.personality[key] = Math.round((civ.personality[key] * 0.6 + fresh[key] * 0.4) * 100) / 100
  }
  civ.council.alarm = true
}

function reform(f: Frame, civ: Civ) {
  const before = civ.government
  const n = civ.stats.provinces
  if (before === 'tribal' && civ.techs.includes('kingship')) civ.government = 'monarchy'
  else if (before === 'monarchy' && n >= 30) civ.government = 'empire'
  else if (before === 'empire' && n < 14) civ.government = 'monarchy'
  if (civ.government === before) return
  const text =
    civ.government === 'empire' ? `${civ.name} proclaims an empire` : `${civ.name} becomes a ${civ.government}`
  emit(f, 'reform', 2, [civ.id], civ.capital, text)
}

function succession(f: Frame, civ: Civ) {
  const old = civ.ruler.name
  const form = governments[civ.government]
  const base = { tribal: 0.4, monarchy: 0.5, republic: 0.6, theocracy: 0.55, empire: 0.45 }[civ.government]
  crown(f, civ, base + f.rng.range(0, 0.3))
  reform(f, civ)
  emit(f, 'ruler', 1, [civ.id], civ.capital, `${old} of ${civ.name} dies. ${civ.ruler.name} ${titles[civ.government]}`)
  const contested = form.crisis * 0.5 + Math.max(0, 0.5 - civ.stability) * 0.4
  if (!f.rng.chance(contested)) return
  if (civ.stats.provinces >= 6) civilWar(f, civ)
  else civ.stability = Math.max(0, civ.stability - 0.2)
}

function coup(f: Frame, civ: Civ) {
  const old = civ.ruler.name
  crown(f, civ, 0.35 + f.rng.range(0, 0.2))
  if (civ.government !== 'tribal' && f.rng.chance(0.4)) {
    const pious = civ.personality.piety > 0.65
    civ.government = pious ? 'theocracy' : civ.techs.includes('philosophy') ? 'republic' : 'monarchy'
  }
  civ.stability = Math.min(1, civ.stability + 0.15)
  emit(f, 'coup', 2, [civ.id], civ.capital, `${civ.ruler.name} overthrows ${old} in ${civ.name}`)
  if (civ.stats.provinces >= 8 && f.rng.chance(0.3)) civilWar(f, civ)
}

// yearly
export function rulers(f: Frame) {
  const { world } = f
  const span = world.config.rules.lifespan
  for (const civ of world.civs) {
    if (!civ.alive || civ.founded === world.tick) continue
    civ.ruler.age++
    const age = civ.ruler.age / span
    const risk = age < 40 ? 0.006 : age < 55 ? 0.02 : age < 70 ? 0.06 : 0.16
    if (f.rng.chance(risk)) succession(f, civ)
    else if (civ.legitimacy < 0.3 && civ.stability < 0.35 && yearOf(world) - yearOf(world, civ.ruler.since) > 3) {
      if (f.rng.chance(0.12)) coup(f, civ)
    }
  }
}
