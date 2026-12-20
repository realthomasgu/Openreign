import { type ChangeEvent, useDeferredValue, useMemo, useRef, useState } from 'react'
import { type WorldConfig, defaultConfig, defaultRules, engineVersion, eras } from '../engine/config.ts'
import { fileName, packScenario, readFile, scenarioOf } from '../store/files.ts'
import { startWorld } from '../store/sim.ts'
import { generateWorld } from '../worldgen/index.ts'
import { rulePresets, worldPresets } from '../worldgen/presets.ts'
import { AiSettings } from './AiPanel.tsx'
import { download } from './download.ts'
import { Choice, Slider, caption, field } from './parts.tsx'
import { Preview } from './Preview.tsx'
import { RealmStep } from './Realms.tsx'

const steps = ['World', 'Realms', 'Rules', 'AI'] as const
type Step = (typeof steps)[number]
type Patch = Partial<WorldConfig>

const times = (value: number) => `${value.toFixed(value < 1 ? 2 : 1)}×`

function newSeed(): string {
  return Math.random().toString(36).slice(2, 8)
}

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)]
}

function matches<T>(value: T, patch: Partial<T>): boolean {
  return Object.entries(patch).every(([k, v]) => value[k as keyof T] === v)
}

function WorldStep({ config, advanced, set }: { config: WorldConfig; advanced: boolean; set: (p: Patch) => void }) {
  const preset = worldPresets.find((p) => matches(config, p.patch))
  return (
    <>
      <Choice
        options={worldPresets}
        value={preset?.id ?? null}
        onChange={(id) => set(worldPresets.find((p) => p.id === id)!.patch)}
      />
      <span className={caption}>Seed</span>
      <div className="flex gap-1">
        <input
          value={config.seed}
          maxLength={60}
          spellCheck={false}
          onChange={(e) => set({ seed: e.target.value })}
          className={field}
        />
        <button type="button" onClick={() => set({ seed: newSeed() })} className="border border-ink/40 px-2 hover:bg-ink/10">
          Reroll
        </button>
      </div>
      <span className={caption}>Map size</span>
      <Choice
        options={[
          { id: 'small', label: 'Small' },
          { id: 'medium', label: 'Medium' },
          { id: 'large', label: 'Large' },
        ]}
        value={config.mapSize}
        onChange={(mapSize) => set({ mapSize })}
      />
      <span className={caption}>Climate</span>
      <Choice
        options={[
          { id: 'cold', label: 'Cold' },
          { id: 'temperate', label: 'Temperate' },
          { id: 'hot', label: 'Hot' },
        ]}
        value={config.climate}
        onChange={(climate) => set({ climate })}
      />
      <div className="mt-2" />
      <Slider
        label="Provinces"
        value={config.provinces}
        min={300}
        max={1500}
        step={50}
        text={config.provinces.toLocaleString('en')}
        onChange={(provinces) => set({ provinces })}
      />
      <Slider
        label="Continents"
        value={config.continents}
        min={1}
        max={6}
        step={1}
        text={String(config.continents)}
        onChange={(continents) => set({ continents })}
      />
      {advanced && (
        <>
          <Slider
            label="Land"
            value={config.landRatio}
            min={0.2}
            max={0.6}
            step={0.02}
            text={`${Math.round(config.landRatio * 100)}% of the map`}
            onChange={(landRatio) => set({ landRatio })}
          />
          <Slider
            label="Resources"
            value={config.resources}
            min={0.5}
            max={2}
            step={0.1}
            text={times(config.resources)}
            onChange={(resources) => set({ resources })}
          />
        </>
      )}
    </>
  )
}

const knobs: { key: keyof typeof defaultRules; label: string; min: number; max: number; step: number }[] = [
  { key: 'techSpeed', label: 'Tech speed', min: 0.25, max: 3, step: 0.05 },
  { key: 'warCost', label: 'War cost', min: 0.25, max: 3, step: 0.05 },
  { key: 'tradeYield', label: 'Trade yield', min: 0, max: 3, step: 0.1 },
  { key: 'adminCost', label: 'Administration cost', min: 0.5, max: 3, step: 0.05 },
  { key: 'rebellion', label: 'Rebellion', min: 0, max: 3, step: 0.1 },
  { key: 'shocks', label: 'Disasters and windfalls', min: 0, max: 3, step: 0.1 },
  { key: 'lifespan', label: 'Ruler lifespan', min: 0.4, max: 2, step: 0.05 },
  { key: 'colonisation', label: 'Colonisation speed', min: 0.25, max: 3, step: 0.05 },
]

function RulesStep({ config, advanced, set }: { config: WorldConfig; advanced: boolean; set: (p: Patch) => void }) {
  const rules = config.rules
  const preset = rulePresets.find((p) => matches(rules, { ...defaultRules, ...p.patch }))
  const change = (patch: Partial<typeof rules>) => set({ rules: { ...rules, ...patch } })
  const length = rules.endYear - rules.startYear
  return (
    <>
      <Choice
        options={rulePresets}
        value={preset?.id ?? null}
        onChange={(id) => set({ rules: { ...defaultRules, ...rulePresets.find((p) => p.id === id)!.patch } })}
      />
      <span className={caption}>Starting age</span>
      <select value={rules.startEra} onChange={(e) => change({ startEra: Number(e.target.value) })} className={field}>
        {eras.map((era, i) => (
          <option key={era} value={i}>
            {era}
          </option>
        ))}
      </select>
      <p className="mt-1 text-ink/60">
        At normal tech speed the Iron Age comes near year 450 and the Atomic Age after about 3,600 years.
      </p>
      <span className={caption}>Start year</span>
      <input
        type="number"
        value={rules.startYear}
        min={-10000}
        max={10000}
        onChange={(e) => {
          const startYear = Math.round(Number(e.target.value)) || 0
          change({ startYear, endYear: startYear + length })
        }}
        className={field}
      />
      <div className="mt-2" />
      <Slider
        label="Length"
        value={length}
        min={50}
        max={4000}
        step={50}
        text={`${length.toLocaleString('en')} years, to ${rules.endYear}`}
        onChange={(years) => change({ endYear: rules.startYear + years })}
      />
      <label className="mt-2 flex items-center gap-2">
        <input type="checkbox" checked={rules.nuclear} onChange={(e) => change({ nuclear: e.target.checked })} />
        Nuclear weapons
      </label>
      {advanced && (
        <>
          <span className={caption}>Multipliers</span>
          {knobs.map((k) => (
            <Slider
              key={k.key}
              label={k.label}
              value={rules[k.key] as number}
              min={k.min}
              max={k.max}
              step={k.step}
              text={times(rules[k.key] as number)}
              onChange={(value) => change({ [k.key]: value })}
            />
          ))}
          {rules.nuclear && (
            <Slider
              label="Nuclear winter after"
              value={rules.winterThreshold}
              min={3}
              max={40}
              step={1}
              text={`${rules.winterThreshold} strikes`}
              onChange={(winterThreshold) => change({ winterThreshold })}
            />
          )}
        </>
      )}
    </>
  )
}

function AiStep({ config, advanced, set }: { config: WorldConfig; advanced: boolean; set: (p: Patch) => void }) {
  const own = config.realms.slice(0, config.civs).filter((r) => r.ai).length
  return (
    <>
      <p className="font-serif text-sm">Who rules the realms</p>
      <AiSettings inline />
      {own > 0 && (
        <p className="mt-2 text-ink/70">
          {own === 1 ? 'One realm has' : `${own} realms have`} a ruler of its own, set under Realms.
        </p>
      )}
      {advanced && (
        <>
          <span className={caption}>Councils meet</span>
          <Choice
            options={[
              { id: 0, label: 'Auto', hint: 'Every 10 years for in-browser models, 5 for the rest' },
              { id: 3, label: '3 years' },
              { id: 5, label: '5 years' },
              { id: 10, label: '10 years' },
              { id: 20, label: '20 years' },
            ]}
            value={config.councilYears}
            onChange={(councilYears) => set({ councilYears })}
          />
        </>
      )}
    </>
  )
}

function surprise(): WorldConfig {
  const era = pick([0, 0, 0, 1, 2, 3, 4, 5])
  const preset = era === 5 ? rulePresets.find((p) => p.id === 'atomic')! : pick(rulePresets.slice(0, -1))
  const startYear = era === 5 ? 1900 : pick([-3000, -1200, 1, 800])
  return {
    ...defaultConfig,
    ...pick(worldPresets).patch,
    seed: newSeed(),
    climate: pick(['cold', 'temperate', 'temperate', 'hot'] as const),
    resources: pick([0.7, 1, 1, 1.4]),
    civs: 3 + Math.floor(Math.random() * 10),
    placement: pick(['spread', 'spread', 'clustered'] as const),
    councilYears: 0,
    realms: [],
    rules: { ...defaultRules, ...preset.patch, startEra: era, startYear, endYear: startYear + pick([300, 600, 1000]) },
  }
}

// onClose(true) after a world starts
export function Wizard({ start, onClose }: { start: WorldConfig; onClose: (started: boolean) => void }) {
  const [config, setConfig] = useState<WorldConfig>(start)
  const [step, setStep] = useState<Step>('World')
  const [advanced, setAdvanced] = useState(false)
  const [open, setOpen] = useState(-1)
  const [note, setNote] = useState('')
  const input = useRef<HTMLInputElement>(null)

  // the map ignores the rules, so only the rest redraws it
  const shape = useDeferredValue(JSON.stringify({ ...config, seed: config.seed.trim() || 'openreign', rules: defaultRules }))
  const preview = useMemo(() => generateWorld(JSON.parse(shape)), [shape])
  const at = steps.indexOf(step)

  function set(patch: Patch) {
    setConfig((c) => ({ ...c, ...patch }))
    setNote('')
  }

  function begin() {
    const seed = config.seed.trim() || newSeed()
    history.replaceState(null, '', location.pathname)
    startWorld({ ...config, seed, realms: config.realms.slice(0, config.civs) })
    onClose(true)
  }

  async function load(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const read = await readFile(file)
      if (read.kind === 'bundle') throw new Error('This file holds saved worlds. Import it from the Worlds menu.')
      setConfig(read.config)
      setOpen(-1)
      setNote(
        read.engine === engineVersion
          ? `Loaded the settings from ${file.name}.`
          : `Loaded ${file.name}. It comes from another engine version, so the world may play out differently.`,
      )
    } catch (error) {
      setNote(error instanceof Error ? error.message : String(error))
    }
  }

  function save() {
    download(packScenario(scenarioOf(config)), `${fileName(config.seed)}.scenario.json`)
  }

  const land = preview.map.land.length
  const masses = preview.map.landmasses.filter((size) => size >= 10).length

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-10 shrink-0 items-center gap-4 border-b border-ink/40 px-3 text-xs">
        <h1 className="hidden font-serif text-lg tracking-wide sm:block">Openreign</h1>
        <span className="hidden font-serif text-lg text-ink/60 md:block">New world</span>
        <nav className="flex border border-ink/40">
          {steps.map((s, i) => (
            <button
              key={s}
              type="button"
              onClick={() => setStep(s)}
              className={`border-l border-ink/30 px-2 py-1 sm:px-3 first:border-l-0 ${
                s === step ? 'bg-ink text-paper' : 'hover:bg-ink/10'
              }`}
            >
              {i + 1}. {s}
            </button>
          ))}
        </nav>
        <label className="ml-auto flex items-center gap-1.5">
          <input type="checkbox" checked={advanced} onChange={(e) => setAdvanced(e.target.checked)} />
          Advanced
        </label>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="order-2 flex min-h-0 flex-1 flex-col border-t border-ink/40 text-xs md:order-1 md:w-[25rem] md:flex-none md:shrink-0 md:border-t-0 md:border-r">
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {step === 'World' && <WorldStep config={config} advanced={advanced} set={set} />}
            {step === 'Realms' && (
              <RealmStep
                config={config}
                preview={preview}
                open={open}
                advanced={advanced}
                onConfig={set}
                onOpen={setOpen}
              />
            )}
            {step === 'Rules' && <RulesStep config={config} advanced={advanced} set={set} />}
            {step === 'AI' && <AiStep config={config} advanced={advanced} set={set} />}
          </div>
          {note && <p className="border-t border-ink/30 px-3 py-2 text-ink/80">{note}</p>}
          <footer className="grid gap-2 border-t border-ink/40 p-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setConfig(surprise())
                  setOpen(-1)
                }}
                className="border border-ink/40 px-2 py-1 hover:bg-ink/10"
              >
                Surprise me
              </button>
              <button type="button" onClick={() => input.current?.click()} className="px-1 py-1 underline">
                Import
              </button>
              <button type="button" onClick={save} className="px-1 py-1 underline">
                Export
              </button>
              <input ref={input} type="file" accept=".json,.gz" onChange={load} className="hidden" />
            </div>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => onClose(false)} className="px-2 py-1 hover:bg-ink/10">
                Cancel
              </button>
              {at > 0 && (
                <button type="button" onClick={() => setStep(steps[at - 1])} className="border border-ink/40 px-2 py-1 hover:bg-ink/10">
                  Back
                </button>
              )}
              {at < steps.length - 1 && (
                <button type="button" onClick={() => setStep(steps[at + 1])} className="border border-ink/40 px-2 py-1 hover:bg-ink/10">
                  Next
                </button>
              )}
              <button type="button" onClick={begin} className="ml-auto border border-ink bg-ink px-3 py-1 text-paper">
                Start world
              </button>
            </div>
          </footer>
        </aside>
        <main className="relative order-1 h-44 min-w-0 shrink-0 md:order-2 md:h-auto md:flex-1">
          <Preview
            world={preview}
            civ={step === 'Realms' ? open : -1}
            onPick={(civ) => {
              if (civ < 0 || civ >= config.civs) return
              setStep('Realms')
              setOpen(civ)
            }}
          />
          <p className="pointer-events-none absolute bottom-2 left-2 border border-ink/40 bg-paper/90 px-2 py-1 text-[11px] tabular-nums">
            {land.toLocaleString('en')} provinces · {masses} {masses === 1 ? 'landmass' : 'landmasses'} ·{' '}
            {preview.civs.length} realms
          </p>
        </main>
      </div>
    </div>
  )
}
