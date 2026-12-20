import { useState } from 'react'
import { eras } from '../engine/config.ts'
import { eraOf } from '../engine/techs.ts'
import type { Civ, World } from '../engine/types.ts'
import { lookAt, select, useSim } from '../store/sim.ts'
import { num, title, yearOf } from './format.ts'
import { Council } from './Council.tsx'
import { Bar, Row, Swatch } from './parts.tsx'
import { Diplomacy, Economy, Military, Overview } from './tabs.tsx'

const tabs = { Overview, Economy, Military, Diplomacy, Council }
type Tab = keyof typeof tabs

function hiddenResource(world: World, resource: string): boolean {
  if (resource === 'oil') return !world.civs.some((c) => c.alive && c.bonus.oil > 0)
  if (resource === 'uranium') return !world.civs.some((c) => c.alive && c.bonus.fission > 0)
  return false
}

function ProvinceCard({ world, id }: { world: World; id: number }) {
  const cell = world.map.cells[id]
  const p = world.provinces[id]
  const b = p.buildings
  const resource = cell.resource && !hiddenResource(world, cell.resource) ? cell.resource : null
  return (
    <section className="border-t border-ink/40 px-3 pt-2 pb-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-serif text-base">{cell.name}</h2>
        <span className="text-[10px] tracking-wider text-ink/60 uppercase">Province</span>
      </div>
      <Row label="Land">
        {title(cell.biome)}
        {cell.river > 0 ? ', river' : ''}
        {cell.coastal ? ', coast' : ''}
      </Row>
      <Row label="Held by">
        {p.owner < 0 ? 'Unclaimed tribes' : world.civs[p.owner].name}
        {p.occupier >= 0 ? `, occupied by ${world.civs[p.occupier].name}` : ''}
      </Row>
      <Row label="People">
        {num(p.population)} {world.cultures[p.culture]?.name}
      </Row>
      <Row label="Yields">
        food {cell.yields.food.toFixed(1)} · goods {cell.yields.materials.toFixed(1)} · coin{' '}
        {cell.yields.wealth.toFixed(1)}
      </Row>
      {resource && <Row label="Resource">{title(resource)}</Row>}
      <Row label="Works">
        {b.farms} farms · {b.roads} roads · {b.markets} markets · {b.forts} forts
      </Row>
      <Bar label="Unrest" share={p.unrest} />
      {p.siege > 0 && <Bar label="Siege" share={p.siege} />}
      {p.fallout > 0.01 && <Bar label="Fallout" share={p.fallout} />}
      {p.crater && <p className="mt-1 text-alarm">A nuclear weapon struck here.</p>}
    </section>
  )
}

function CivHeader({ world, civ }: { world: World; civ: Civ }) {
  const parent = world.civs[civ.parent]
  return (
    <header className="px-3 pt-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="truncate font-serif text-xl">
          <Swatch colour={civ.colour} />
          {civ.name}
        </h2>
        <button
          type="button"
          onClick={() => lookAt({ kind: 'civ', id: civ.id })}
          disabled={!civ.alive}
          className="shrink-0 border border-ink/40 px-1.5 text-[11px] hover:bg-ink hover:text-paper disabled:opacity-40"
        >
          Find
        </button>
      </div>
      <p className="text-ink/70">
        {title(civ.government)} · {eras[eraOf(civ)]} · founded {yearOf(world, civ.founded)}
        {parent && (
          <>
            {' '}
            from{' '}
            <button type="button" className="underline" onClick={() => select(parent.id)}>
              {parent.name}
            </button>
          </>
        )}
      </p>
      {civ.alive ? (
        <p className="text-ink/70">
          {civ.ruler.name}, {civ.ruler.age}, {civ.ruler.traits.join(' and ')}
        </p>
      ) : (
        <p className="text-alarm">Fell in {yearOf(world, civ.fell)}</p>
      )}
    </header>
  )
}

export function Inspector() {
  const world = useSim((s) => s.world)
  const civId = useSim((s) => s.civ)
  const province = useSim((s) => s.province)
  const [tab, setTab] = useState<Tab>('Overview')
  const civ = world?.civs[civId]
  const Body = tabs[tab]
  const picked = civId >= 0 || province >= 0

  // a sheet over the map on a phone, only while something is picked
  return (
    <aside
      className={`${picked ? 'flex' : 'hidden'} absolute inset-x-0 bottom-0 z-30 h-[55%] flex-col border-t border-ink/40 bg-paper text-xs md:static md:flex md:h-auto md:w-80 md:shrink-0 md:border-t-0 md:border-l`}
    >
      <button type="button" onClick={() => select(-1)} className="border-b border-ink/30 py-1 text-ink/60 md:hidden">
        Close
      </button>
      {world && civ ? (
        <>
          <CivHeader world={world} civ={civ} />
          <nav className="mt-2 flex border-y border-ink/40">
            {(Object.keys(tabs) as Tab[]).map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setTab(name)}
                className={`flex-1 border-l border-ink/30 py-1 first:border-l-0 ${
                  tab === name ? 'bg-ink text-paper' : 'hover:bg-ink/10'
                }`}
              >
                {name}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
            <Body world={world} civ={civ} />
          </div>
        </>
      ) : (
        <p className="flex-1 px-3 pt-3 text-ink/60">Pick a realm from the list or the map to read its books.</p>
      )}
      {world && province >= 0 && <ProvinceCard world={world} id={province} />}
    </aside>
  )
}
