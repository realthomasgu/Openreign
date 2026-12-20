import { type FormEvent, useMemo, useState } from 'react'
import { defaultConfig } from '../engine/config.ts'
import { makeLanguage, placeName } from '../engine/names/language.ts'
import { makeRng } from '../engine/rng.ts'
import type { World } from '../engine/types.ts'
import { generateWorld } from '../worldgen/index.ts'
import { MapCanvas } from './MapCanvas.tsx'

function randomSeed(): string {
  const rng = makeRng(String(Date.now()))
  return placeName(makeLanguage(rng), rng, new Set()).toLowerCase()
}

function CivTable({ world }: { world: World }) {
  const rows = world.civs.map((civ) => {
    const held = world.map.land.filter((id) => world.provinces[id].owner === civ.id)
    return { civ, provinces: held.length, people: held.reduce((sum, id) => sum + world.provinces[id].population, 0) }
  })
  return (
    <table className="w-full text-xs tabular-nums">
      <thead>
        <tr className="border-b border-ink/30 text-left text-[10px] tracking-wider text-ink/60 uppercase">
          <th className="py-1 font-normal">Realm</th>
          <th className="py-1 font-normal">Rule</th>
          <th className="py-1 text-right font-normal">Prov.</th>
          <th className="py-1 text-right font-normal">People</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ civ, provinces, people }) => (
          <tr key={civ.id} className="border-b border-ink/10 last:border-0">
            <td className="py-1 pr-3">
              <span className="mr-2 inline-block size-2.5 align-[-1px]" style={{ background: civ.colour }} />
              <span className="font-serif text-sm">{civ.name}</span>
            </td>
            <td className="py-1 pr-3 text-ink/70">{civ.government}</td>
            <td className="py-1 text-right">{provinces}</td>
            <td className="py-1 text-right">{people.toLocaleString('en')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function App() {
  const [seed, setSeed] = useState(() => new URLSearchParams(location.search).get('seed') || defaultConfig.seed)
  const [draft, setDraft] = useState(seed)
  const world = useMemo(() => generateWorld({ ...defaultConfig, seed }), [seed])

  function load(next: string) {
    setSeed(next)
    setDraft(next)
    history.replaceState(null, '', `?seed=${encodeURIComponent(next)}`)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (draft.trim()) load(draft.trim())
  }

  return (
    <div className="flex h-full">
      <aside className="w-72 shrink-0 overflow-y-auto border-r border-ink/40 p-3">
        <h1 className="font-serif text-xl tracking-wide">Openreign</h1>
        <form onSubmit={submit} className="mt-2 flex gap-1.5 text-xs">
          <label className="flex min-w-0 flex-1 items-center gap-1.5 border border-ink/40 px-2">
            <span className="text-[10px] tracking-wider text-ink/60 uppercase">Seed</span>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent py-1 outline-none"
            />
          </label>
          <button type="submit" className="border border-ink/40 px-2 hover:bg-ink hover:text-paper">
            Draw
          </button>
          <button
            type="button"
            onClick={() => load(randomSeed())}
            className="border border-ink/40 px-2 hover:bg-ink hover:text-paper"
          >
            Random
          </button>
        </form>
        <div className="mt-3">
          <CivTable world={world} />
        </div>
        <p className="mt-2 border-t border-ink/30 pt-2 text-[11px] text-ink/60 tabular-nums">
          {world.map.land.length} provinces on {world.map.landmasses.length} landmasses
        </p>
      </aside>
      <main className="min-w-0 flex-1">
        <MapCanvas world={world} />
      </main>
    </div>
  )
}
