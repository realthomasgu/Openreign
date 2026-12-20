import { techCost } from '../engine/systems/research.ts'
import { branches, techById, techs } from '../engine/techs.ts'
import type { Civ, Treaty, War, World } from '../engine/types.ts'
import { standing, standings } from '../render/modes.ts'
import { lookAt, select, useSim } from '../store/sim.ts'
import { num, pct, title, yearOf } from './format.ts'
import { Bar, Heading, Row, Swatch } from './parts.tsx'

type Props = { world: World; civ: Civ }

const traits = ['aggression', 'expansionism', 'honour', 'greed', 'piety', 'xenophobia', 'risk', 'patience'] as const

export function Overview({ world, civ }: Props) {
  const s = civ.stats
  const alive = world.civs.filter((c) => c.alive)
  const rank = alive.filter((c) => c.stats.power > s.power).length + 1
  const { events } = useSim.getState()
  const recent = []
  for (let i = events.length - 1; i >= 0 && recent.length < 6; i--) {
    if (events[i].weight >= 1 && events[i].actors.includes(civ.id)) recent.push(events[i])
  }
  return (
    <>
      <Heading>Realm</Heading>
      <Row label="Provinces">
        {s.provinces}
        {s.occupied > 0 ? `, ${s.occupied} occupied` : ''}
      </Row>
      <Row label="People">{num(s.population)}</Row>
      <Row label="Power">
        {num(s.power)}, rank {rank} of {alive.length}
      </Row>
      <Row label="Capital">
        <button type="button" className="underline" onClick={() => lookAt({ kind: 'cell', id: civ.capital })}>
          {world.map.cells[civ.capital].name}
        </button>
      </Row>
      <Row label="Reputation">{Math.round(civ.reputation)}</Row>

      <Heading>State</Heading>
      <Bar label="Stability" share={civ.stability} />
      <Bar label="Legitimacy" share={civ.legitimacy} />
      <Bar label="War weariness" share={civ.exhaustion} />
      <Bar label="Admin load" share={s.load / s.capacity} />

      <Heading>Goals</Heading>
      {civ.policy.goals.length === 0 && <p className="text-ink/50">None set.</p>}
      <ul>
        {civ.policy.goals.map((goal) => (
          <li key={goal} className="font-serif text-sm">
            {goal}
          </li>
        ))}
      </ul>

      <Heading>Temper</Heading>
      <div className="grid grid-cols-2 gap-x-3">
        {traits.map((trait) => (
          <div key={trait} className="flex items-center gap-2 py-px">
            <span className="w-20 text-ink/60">{title(trait)}</span>
            <span className="h-1.5 flex-1 bg-ink/10">
              <span className="block h-full bg-ink/70" style={{ width: pct(civ.personality[trait]) }} />
            </span>
          </div>
        ))}
      </div>

      <Heading>Lately</Heading>
      {recent.length === 0 && <p className="text-ink/50">Quiet years.</p>}
      <ul>
        {recent.map((e, i) => (
          <li key={`${e.tick}-${i}`} className="flex gap-2 py-px">
            <span className="w-9 shrink-0 text-right text-ink/50 tabular-nums">{yearOf(world, e.tick)}</span>
            <span>{e.text}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

const budgetParts = [
  ['military', 'Army', '#8a3b2e'],
  ['infrastructure', 'Works', '#8a6a2f'],
  ['research', 'Learning', '#2f6f6a'],
  ['reserves', 'Reserve', '#6b665c'],
] as const

export function Economy({ world, civ }: Props) {
  const s = civ.stats
  const tech = techById.get(civ.research.tech)
  const known = new Set(civ.techs)
  const found = new Set<string>()
  for (const id of world.map.land) {
    const r = world.map.cells[id].resource
    if (r && world.provinces[id].owner === civ.id) found.add(r)
  }
  if (!civ.bonus.oil) found.delete('oil')
  if (!civ.bonus.fission) found.delete('uranium')
  const partners = world.treaties.filter((t) => t.type === 'trade' && t.parties.includes(civ.id)).length
  return (
    <>
      <Heading>Treasury</Heading>
      <Row label="Gold">{num(civ.treasury)}</Row>
      <Row label="Revenue a season">{num(s.revenue)}</Row>
      <Row label="Tax">{pct(civ.policy.tax)}</Row>
      <Row label="Trade partners">{partners}</Row>

      <Heading>Budget</Heading>
      <div className="mt-1 flex h-2">
        {budgetParts.map(([key, , colour]) => (
          <span key={key} style={{ width: `${civ.policy.budget[key]}%`, background: colour }} />
        ))}
      </div>
      <div className="mt-1 grid grid-cols-2 tabular-nums">
        {budgetParts.map(([key, label, colour]) => (
          <span key={key}>
            <Swatch colour={colour} />
            {label} {Math.round(civ.policy.budget[key])}
          </span>
        ))}
      </div>

      <Heading>Works</Heading>
      <Row label="Building">
        {civ.project ? `${title(civ.project.kind)} in ${world.map.cells[civ.project.province].name}` : 'Nothing'}
      </Row>
      <Row label="Fund">{num(civ.works)}</Row>
      <Row label="Resources">{found.size > 0 ? [...found].join(', ') : 'None'}</Row>

      <Heading>Learning</Heading>
      <Row label="Studying">{tech ? tech.name : 'Nothing left to learn'}</Row>
      {tech && <Bar label="Progress" share={civ.research.progress / techCost(civ, tech)} />}
      <Row label="Focus">{civ.policy.focus ? title(civ.policy.focus) : 'None'}</Row>
      <Row label="Known">
        {civ.techs.length} of {techs.length}
      </Row>
      {branches.map((branch) => {
        const line = techs.filter((t) => t.branch === branch)
        const latest = line.findLast((t) => known.has(t.id))
        return (
          <Row key={branch} label={title(branch)}>
            {latest ? latest.name : 'Nothing yet'}
          </Row>
        )
      })}
    </>
  )
}

function WarCard({ world, civ, war }: Props & { war: War }) {
  const attacking = war.attackers.includes(civ.id)
  const foes = (attacking ? war.defenders : war.attackers).map((id) => world.civs[id].name)
  const score = attacking ? war.score : -war.score
  return (
    <div className="border-b border-ink/15 py-1 last:border-0">
      <div className="flex justify-between gap-2">
        <span className="truncate font-serif text-sm">{war.name}</span>
        <span className="shrink-0 text-ink/60 tabular-nums">since {yearOf(world, war.start)}</span>
      </div>
      <div className="text-ink/70">
        {attacking ? 'Attacking' : 'Defending against'} {foes.join(', ')}
        {war.nuclear ? ' · nuclear' : ''}
      </div>
      <div className="mt-0.5 flex items-center gap-2">
        <span className="relative h-1.5 flex-1 bg-ink/10">
          <span
            className={`absolute top-0 h-full ${score >= 0 ? 'bg-ink/70' : 'bg-alarm'}`}
            style={{ left: `${score >= 0 ? 50 : 50 + score / 2}%`, width: `${Math.abs(score) / 2}%` }}
          />
          <span className="absolute top-[-2px] left-1/2 h-2.5 w-px bg-ink/60" />
        </span>
        <span className="w-8 text-right tabular-nums">{Math.round(score)}</span>
      </div>
    </div>
  )
}

const doctrines = { no_first_use: 'No first use', retaliate: 'Retaliate', first_strike: 'First strike' }

export function Military({ world, civ }: Props) {
  const s = civ.stats
  const armies = world.armies.filter((a) => a.owner === civ.id).sort((a, b) => b.strength - a.strength)
  const wars = world.wars.filter((w) => w.attackers.includes(civ.id) || w.defenders.includes(civ.id))
  const n = civ.nuclear
  return (
    <>
      <Heading>Forces</Heading>
      <Row label="Soldiers">
        {num(s.army)} in {armies.length} {armies.length === 1 ? 'army' : 'armies'}
      </Row>
      <Row label="Arms">×{((1 + civ.bonus.army) * s.arms).toFixed(2)}</Row>
      <Row label="Spending a season">{num(s.military)}</Row>
      <Row label="War chest">{num(civ.muster)}</Row>
      {civ.bonus.air > 0 && <Row label="Air wings">{s.wings}</Row>}

      {world.config.rules.nuclear && (civ.bonus.fission > 0 || n.programme >= 0) && (
        <>
          <Heading>Nuclear</Heading>
          {n.programme < 0 ? (
            <Row label="Programme">Not begun</Row>
          ) : n.programme < 1 ? (
            <Bar label="Programme" share={n.programme} />
          ) : (
            <Row label="Warheads">{n.warheads}</Row>
          )}
          <Row label="Doctrine">{doctrines[n.doctrine]}</Row>
          <Row label="Delivery">{civ.bonus.rocketry ? 'Missiles' : civ.bonus.air ? 'Bombers' : 'None'}</Row>
        </>
      )}

      <Heading>Wars</Heading>
      {wars.length === 0 && <p className="text-ink/50">At peace.</p>}
      {wars.map((war) => (
        <WarCard key={war.id} world={world} civ={civ} war={war} />
      ))}

      <Heading>Armies</Heading>
      {armies.length === 0 && <p className="text-ink/50">None in the field.</p>}
      {armies.slice(0, 8).map((army) => (
        <button
          key={army.id}
          type="button"
          onClick={() => lookAt({ kind: 'cell', id: army.province })}
          className="flex w-full justify-between gap-2 py-px text-left hover:bg-ink/5"
        >
          <span className="truncate">
            {world.map.cells[army.province].name}
            {army.path.length > 0 ? `, marching to ${world.map.cells[army.path[army.path.length - 1]].name}` : ''}
          </span>
          <span className="shrink-0 tabular-nums">
            {num(army.strength)} · morale {pct(army.morale)}
          </span>
        </button>
      ))}
    </>
  )
}

function treatyLabel(t: Treaty, civ: number): string {
  const first = t.parties[0] === civ
  if (t.type === 'vassalage') return first ? 'overlord' : 'vassal'
  if (t.type === 'tribute') return first ? 'takes tribute' : 'pays tribute'
  const labels = {
    trade: 'trade',
    non_aggression: 'pact',
    alliance: 'alliance',
    coalition: 'coalition',
    arms_limit: 'arms treaty',
    peace: 'truce',
  }
  return labels[t.type]
}

const order = Object.keys(standings)

export function Diplomacy({ world, civ }: Props) {
  const others = world.civs
    .filter((c) => c.alive && c.id !== civ.id)
    .map((other) => ({ other, stands: standing(world, civ.id, other.id) }))
    .sort((a, b) => order.indexOf(a.stands) - order.indexOf(b.stands) || b.other.stats.power - a.other.stats.power)
  return (
    <>
      <Heading>Other realms</Heading>
      <div className="flex gap-2 text-[10px] tracking-wider text-ink/50 uppercase">
        <span className="flex-1">Realm</span>
        <span className="w-14">Stance</span>
        <span className="w-8 text-right">Opin.</span>
        <span className="w-8 text-right">Trust</span>
      </div>
      {others.map(({ other, stands }) => {
        const r = civ.relations[other.id]
        const shared = world.treaties.filter((t) => t.parties.includes(civ.id) && t.parties.includes(other.id))
        return (
          <button
            key={other.id}
            type="button"
            onClick={() => select(other.id)}
            className="block w-full border-b border-ink/10 py-0.5 text-left last:border-0 hover:bg-ink/5"
          >
            <span className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate">
                <Swatch colour={other.colour} />
                <span className="font-serif text-sm">{other.name}</span>
              </span>
              <span className={`w-14 ${stands === 'war' ? 'text-alarm' : 'text-ink/70'}`}>
                {stands === 'war' ? 'at war' : (civ.policy.stances[other.id] ?? 'neutral')}
              </span>
              <span className="w-8 text-right tabular-nums">{Math.round(r?.opinion ?? 0)}</span>
              <span className="w-8 text-right tabular-nums">{Math.round(r?.trust ?? 0)}</span>
            </span>
            {shared.length > 0 && (
              <span className="block pl-4 text-ink/60">
                {shared
                  .map((t) => treatyLabel(t, civ.id) + (t.end > 0 ? ` to ${yearOf(world, t.end)}` : ''))
                  .join(', ')}
              </span>
            )}
          </button>
        )
      })}
      {others.length === 0 && <p className="text-ink/50">No other realm stands.</p>}
    </>
  )
}
