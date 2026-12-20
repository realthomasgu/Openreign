import { balance } from '../config.ts'
import type { Frame } from '../frame.ts'
import type { World } from '../types.ts'

export function foodCap(world: World, id: number): number {
  const p = world.provinces[id]
  let cap = world.map.cells[id].yields.food * balance.foodPerYield * p.harvest * (1 - 0.7 * p.fallout)
  if (world.winter > 0) cap *= balance.winterFood
  if (p.owner < 0) return cap * balance.tribalShare
  return cap * (1 + balance.farm * p.buildings.farms) * (1 + world.civs[p.owner].bonus.food)
}

export function produce(f: Frame) {
  const { world } = f
  const { cells } = world.map
  f.wealth = world.civs.map(() => 0)
  f.materials = world.civs.map(() => 0)
  f.levels = world.civs.map(() => 0)
  for (const id of world.map.land) {
    const p = world.provinces[id]
    if (p.owner < 0) continue
    const civ = world.civs[p.owner]
    const cell = cells[id]
    const b = p.buildings
    const crowd = Math.sqrt(p.population / 1000)
    let wealth =
      cell.yields.wealth * crowd * (1 + balance.market * b.markets + balance.road * b.roads) * (1 + civ.bonus.wealth)
    let materials = cell.yields.materials * crowd * (1 + civ.bonus.materials)
    wealth *= 1 - 0.5 * p.unrest
    const r = cell.resource
    if (r === 'gold') wealth *= 1.6
    else if (r === 'spice') wealth *= 1.4
    else if (r === 'salt') wealth *= 1.25
    else if (r === 'oil' && civ.bonus.oil) wealth *= 1.5
    else if (r === 'iron') materials *= 1.5
    else if (r === 'coal') materials *= 1.3
    f.levels[p.owner] += b.farms + b.roads + b.markets + b.forts
    if (p.occupier >= 0) {
      f.wealth[p.occupier] += wealth * balance.occupiedShare
    } else {
      f.wealth[p.owner] += wealth
      f.materials[p.owner] += materials
    }
  }
}

// each trade treaty pays both sides. An occupied capital cuts the route.
function tradeIncome(f: Frame): number[] {
  const { world } = f
  const income = world.civs.map(() => 0)
  for (const t of world.treaties) {
    if (t.type !== 'trade') continue
    const [a, b] = t.parties
    const seatA = world.provinces[world.civs[a].capital]
    const seatB = world.provinces[world.civs[b].capital]
    if (seatA.occupier >= 0 || seatB.occupier >= 0) continue
    const reach = 1 + (world.civs[a].bonus.trade + world.civs[b].bonus.trade) / 2
    const markets = 1 + 0.1 * (seatA.buildings.markets + seatB.buildings.markets)
    const value =
      (balance.trade * world.config.rules.tradeYield * balance.gold * Math.sqrt(f.wealth[a] * f.wealth[b]) * reach * markets) /
      (1 + t.span / 15)
    income[a] += value
    income[b] += value
  }
  return income
}

export function treasury(f: Frame) {
  const { world } = f
  const trade = tradeIncome(f)
  const gross = world.civs.map((civ) => {
    if (!civ.alive) return 0
    const boom = civ.golden > world.tick ? 1.2 : 1
    return f.wealth[civ.id] * civ.policy.tax * balance.gold * boom + trade[civ.id]
  })
  const flow = [...gross]
  for (const t of world.treaties) {
    if (t.type !== 'tribute' && t.type !== 'vassalage') continue
    const [to, payer] = t.parties
    const sum = gross[payer] * (t.type === 'tribute' ? balance.tributeRate : balance.vassalRate)
    flow[payer] -= sum
    flow[to] += sum
  }

  f.science = world.civs.map(() => 0)
  for (const civ of world.civs) {
    if (!civ.alive) continue
    const s = civ.stats
    const budget = civ.policy.budget
    s.revenue = flow[civ.id]
    const overload = Math.max(0, s.load / s.capacity - 1)
    const fixed = s.load * balance.admin * (1 + overload) + f.levels[civ.id] * balance.buildingUpkeep
    const net = s.revenue - fixed
    let spare = 0
    if (net > 0) {
      s.military = (net * budget.military) / 100
      const works = (net * budget.infrastructure) / 100
      const ratio = f.materials[civ.id] / Math.max(1, f.wealth[civ.id])
      civ.works += works * (0.6 + 0.4 * Math.min(2, ratio))
      f.science[civ.id] = (net * budget.research) / 100
      spare = (net * budget.reserves) / 100
    } else {
      s.military = 0
      spare = net
    }
    const premium = civ.bonus.oil && !s.oil ? balance.oilPremium : 1
    const upkeep = (s.army * balance.armyUpkeep + s.wings * balance.wingUpkeep) * premium
    civ.muster += s.military - upkeep
    if (civ.muster < 0) {
      spare += civ.muster
      civ.muster = 0
    }
    civ.treasury += spare

    const cap = 100 + s.revenue * 40
    if (civ.muster > cap) {
      civ.treasury += civ.muster - cap
      civ.muster = cap
    }
    if (civ.works > cap) {
      civ.treasury += civ.works - cap
      civ.works = cap
    }
    if (civ.treasury < -cap) civ.treasury = -cap
  }

  // unpaid armies melt away
  for (const army of world.armies) {
    if (army.owner < 0 || world.civs[army.owner].treasury >= 0) continue
    army.strength = Math.floor(army.strength * 0.97)
    army.morale = Math.max(0.1, army.morale - 0.03)
  }
}
