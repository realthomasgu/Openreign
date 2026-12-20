import type { RealmSetup, WorldConfig } from '../engine/config.ts'
import { civColours } from '../engine/setup.ts'
import type { Government, Personality, World } from '../engine/types.ts'
import { connections } from '../store/ai.ts'
import { realmPresets } from '../worldgen/presets.ts'
import { Choice, Slider, Swatch, caption, field } from './parts.tsx'

const governments: Government[] = ['tribal', 'monarchy', 'theocracy', 'republic', 'empire']

const traits: [keyof Personality, string, string][] = [
  ['aggression', 'Aggression', 'Peaceful'],
  ['expansionism', 'Expansion', 'Content'],
  ['honour', 'Honour', 'Faithless'],
  ['greed', 'Greed', 'Frugal'],
  ['piety', 'Piety', 'Worldly'],
  ['xenophobia', 'Xenophobia', 'Open'],
  ['risk', 'Risk', 'Careful'],
  ['patience', 'Patience', 'Rash'],
]

type Props = {
  config: WorldConfig
  preview: World
  open: number
  advanced: boolean
  onConfig: (patch: Partial<WorldConfig>) => void
  onOpen: (civ: number) => void
}

function rulerLabel(ai: string | undefined): string {
  return ai ? connections.find((c) => c.id === ai)!.label : 'Same as the world'
}

function Editor({ id, setup, preview, advanced, onChange }: {
  id: number
  setup: RealmSetup
  preview: World
  advanced: boolean
  onChange: (next: RealmSetup) => void
}) {
  const civ = preview.civs[id]
  if (!civ) return null
  const set = (patch: Partial<RealmSetup>) => onChange({ ...setup, ...patch })
  const mind = setup.personality ?? civ.personality

  return (
    <div className="border-x border-b border-ink/30 px-2 pb-2">
      <span className={caption}>Name</span>
      <input
        value={setup.name ?? ''}
        placeholder={civ.name}
        maxLength={40}
        onChange={(e) => set({ name: e.target.value || undefined })}
        className={field}
      />
      <span className={caption}>Colour</span>
      <div className="flex flex-wrap gap-1">
        {civColours.slice(0, 16).map((colour) => (
          <button
            key={colour}
            type="button"
            aria-label={colour}
            onClick={() => set({ colour })}
            className={`size-5 border ${civ.colour === colour ? 'border-ink outline outline-ink' : 'border-ink/20'}`}
            style={{ background: colour }}
          />
        ))}
      </div>
      <div className="mt-1 grid grid-cols-2 gap-2">
        <label>
          <span className={caption}>Government</span>
          <select
            value={civ.government}
            onChange={(e) => set({ government: e.target.value as Government })}
            className={`${field} capitalize`}
          >
            {governments.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={caption}>Ruled by</span>
          <select
            value={setup.ai ?? ''}
            onChange={(e) => set({ ai: e.target.value || undefined })}
            className={field}
          >
            <option value="">Same as the world</option>
            {connections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {advanced && (
        <>
          <span className={caption}>Temper</span>
          <div className="grid grid-cols-2 gap-x-3">
            {traits.map(([key, high, low]) => (
              <Slider
                key={key}
                label={high}
                value={mind[key]}
                min={0}
                max={1}
                step={0.05}
                text={mind[key] < 0.3 ? low : `${Math.round(mind[key] * 100)}`}
                onChange={(value) => set({ personality: { ...mind, [key]: value } })}
              />
            ))}
          </div>
          <span className={caption}>Extra instructions for this council</span>
          <textarea
            value={setup.prompt ?? ''}
            rows={2}
            onChange={(e) => set({ prompt: e.target.value.slice(0, 600) || undefined })}
            className={field}
          />
        </>
      )}
      {Object.keys(setup).length > 0 && (
        <button type="button" onClick={() => onChange({})} className="mt-2 underline">
          Let the seed decide this realm
        </button>
      )}
    </div>
  )
}

export function RealmStep({ config, preview, open, advanced, onConfig, onOpen }: Props) {
  const preset = realmPresets.find((p) => p.patch.civs === config.civs && p.patch.placement === config.placement)

  function change(id: number, next: RealmSetup) {
    const realms = [...config.realms]
    while (realms.length <= id) realms.push({})
    realms[id] = next
    onConfig({ realms })
  }

  return (
    <>
      <Choice
        options={realmPresets}
        value={preset?.id ?? null}
        onChange={(id) => onConfig(realmPresets.find((p) => p.id === id)!.patch)}
      />
      <div className="mt-2" />
      <Slider
        label="Realms"
        value={config.civs}
        min={2}
        max={16}
        step={1}
        text={String(config.civs)}
        onChange={(civs) => onConfig({ civs })}
      />
      <span className={caption}>Placement</span>
      <Choice
        options={[
          { id: 'spread', label: 'Spread out' },
          { id: 'clustered', label: 'Close together' },
        ]}
        value={config.placement}
        onChange={(placement) => onConfig({ placement })}
      />
      <span className={caption}>Founding realms</span>
      <p className="mb-1 text-ink/60">Pick one here or on the map to change it.</p>
      {preview.civs.slice(0, config.civs).map((civ) => {
        const setup = config.realms[civ.id] ?? {}
        const shown = open === civ.id
        return (
          <div key={civ.id} className="-mt-px first:mt-0">
            <button
              type="button"
              onClick={() => onOpen(shown ? -1 : civ.id)}
              className={`flex w-full items-baseline gap-1 border border-ink/30 px-2 py-1 text-left ${
                shown ? 'bg-ink/10' : 'hover:bg-ink/5'
              }`}
            >
              <Swatch colour={civ.colour} />
              <span className="font-serif text-sm">{civ.name}</span>
              <span className="text-ink/60 capitalize">{civ.government}</span>
              <span className="ml-auto text-ink/60">{rulerLabel(setup.ai)}</span>
            </button>
            {shown && (
              <Editor
                id={civ.id}
                setup={setup}
                preview={preview}
                advanced={advanced}
                onChange={(next) => change(civ.id, next)}
              />
            )}
          </div>
        )
      })}
    </>
  )
}
