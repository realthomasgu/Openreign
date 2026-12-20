import { balance, eras } from '../config.ts'
import { type Frame, emit, near } from '../frame.ts'
import { type Tech, learn, open, techById } from '../techs.ts'
import type { Civ } from '../types.ts'

export function techCost(civ: Civ, tech: Tech): number {
  return balance.techCost[tech.era] * (1 + balance.techPerProvince * civ.stats.provinces)
}

function choose(f: Frame, civ: Civ) {
  const options = open(civ)
  if (options.length === 0) {
    civ.research.tech = ''
    return
  }
  const p = civ.personality
  const taste = {
    farming: 0.9 + 0.4 * p.expansionism,
    trade: 0.7 + 0.6 * p.greed,
    statecraft: 0.7 + 0.5 * p.patience,
    war: 0.6 + 0.8 * p.aggression,
  }
  const first = Math.min(...options.map((t) => t.era))
  let best = options[0]
  let bestScore = -1
  for (const tech of options) {
    let score = taste[tech.branch] * f.rng.range(0.7, 1.3)
    if (tech.branch === civ.policy.focus) score *= 3
    if (tech.era > first) score *= 0.5
    if (score > bestScore) {
      best = tech
      bestScore = score
    }
  }
  civ.research.tech = best.id
}

export function research(f: Frame) {
  const { world } = f
  for (const civ of world.civs) {
    if (!civ.alive) continue
    if (!civ.research.tech) choose(f, civ)
    const tech = techById.get(civ.research.tech)
    if (!tech) continue

    // neighbours and trade partners who hold the tech pass it on
    let teachers = 0
    for (const other of near(f, civ.id)) if (world.civs[other].techs.includes(tech.id)) teachers++
    for (const t of world.treaties) {
      if (t.type !== 'trade' || !t.parties.includes(civ.id)) continue
      const partner = t.parties[0] === civ.id ? t.parties[1] : t.parties[0]
      if (world.civs[partner].techs.includes(tech.id)) teachers++
    }
    const base =
      Math.sqrt(civ.stats.population / 1000) * (balance.scienceBase + balance.scienceShare * f.science[civ.id])
    const boom = civ.golden > world.tick ? 1.3 : 1
    civ.research.progress +=
      base * (1 + civ.bonus.research) * (1 + 0.35 * Math.min(3, teachers)) * boom * world.config.rules.techSpeed

    const cost = techCost(civ, tech)
    if (civ.research.progress < cost) continue
    const before = civ.techs.filter((id) => techById.get(id)!.era === tech.era).length
    learn(civ, tech.id)
    civ.research.progress = Math.min(civ.research.progress - cost, cost * 0.5)
    if (before === 0 && tech.era > 0) {
      emit(f, 'era', 2, [civ.id], civ.capital, `${civ.name} enters the ${eras[tech.era]}`, { era: tech.era })
    } else {
      emit(f, 'tech', 0, [civ.id], -1, `${civ.name} learns ${tech.name}`, { tech: tech.id })
    }
    choose(f, civ)
  }
}
