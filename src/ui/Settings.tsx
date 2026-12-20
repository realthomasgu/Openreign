import { type ReactNode, useEffect, useState } from 'react'
import { engineVersion } from '../engine/config.ts'
import { deleteModels } from '../store/ai.ts'
import { packReplay } from '../store/files.ts'
import { setPrefs, usePrefs } from '../store/prefs.ts'
import { deleteAllSaves, listSaves } from '../store/saves.ts'
import { stopAutosave } from '../store/sim.ts'
import { AiSettings } from './AiPanel.tsx'
import { download } from './download.ts'
import { Page } from './Page.tsx'

const button = 'border border-ink/40 px-2 py-1 hover:bg-ink/10 disabled:opacity-40'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-ink/40 py-4 text-xs first:border-t-0">
      <h2 className="mb-2 font-serif text-lg">{title}</h2>
      {children}
    </section>
  )
}

function megabytes(bytes: number): string {
  if (bytes < 1e6) return 'under 1 MB'
  return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`
}

function Storage() {
  const [used, setUsed] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)

  function measure() {
    navigator.storage?.estimate().then((e) => setUsed(e.usage ?? 0), () => setUsed(null))
  }
  useEffect(measure, [])

  async function clearModels() {
    setBusy(true)
    await deleteModels()
    setBusy(false)
    measure()
  }

  return (
    <>
      <p>
        {used === null
          ? 'This browser does not report how much it stores.'
          : `Openreign keeps ${megabytes(used)} in this browser, most of it model weights.`}
      </p>
      <button type="button" onClick={clearModels} disabled={busy} className={`${button} mt-2`}>
        {busy ? 'Deleting' : 'Delete downloaded models'}
      </button>
      <p className="mt-1.5 text-ink/60">The next world that asks for a model downloads it again.</p>
    </>
  )
}

function Data() {
  const [sure, setSure] = useState(false)
  const [note, setNote] = useState('')

  async function exportAll() {
    const saves = await listSaves()
    if (saves.length === 0) {
      setNote('No saves to export yet.')
      return
    }
    const files = saves.map((save) => ({ ...save, id: undefined, saved: undefined }))
    download(await packReplay({ kind: 'bundle', engine: engineVersion, saves: files }), 'openreign-saves.openreign.json')
    setNote(`Exported ${saves.length} saves. Import the file from the Worlds menu to bring them back.`)
  }

  async function wipe() {
    stopAutosave()
    await Promise.all([deleteAllSaves(), deleteModels()])
    for (const key of ['openreign.ai', 'openreign.prefs']) localStorage.removeItem(key)
    location.reload()
  }

  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={exportAll} className={button}>
          Export all saves
        </button>
        {sure ? (
          <>
            <button type="button" onClick={wipe} className="border border-alarm bg-alarm px-2 py-1 text-paper">
              Delete it all
            </button>
            <button type="button" onClick={() => setSure(false)} className="px-2 py-1 underline">
              Keep it
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setSure(true)} className={`${button} text-alarm`}>
            Delete everything
          </button>
        )}
      </div>
      {sure && <p className="mt-1.5 text-alarm">This deletes your saves, your keys, your settings and the downloaded models.</p>}
      {note && <p className="mt-1.5">{note}</p>}
    </>
  )
}

export function Settings({ onClose }: { onClose: () => void }) {
  const motion = usePrefs((s) => s.motion)
  const demo = usePrefs((s) => s.demo)

  return (
    <Page title="Settings" onClose={onClose}>
      <Section title="Who rules">
        <AiSettings inline />
        <p className="mt-2 text-ink/60">New worlds use this pick. The wizard can give each realm its own.</p>
      </Section>
      <Section title="Storage">
        <Storage />
      </Section>
      <Section title="Display">
        <div className="flex gap-4">
          <label className="flex items-center gap-1.5">
            <input type="radio" checked={motion === 'full'} onChange={() => setPrefs({ motion: 'full' })} />
            Full motion
          </label>
          <label className="flex items-center gap-1.5">
            <input type="radio" checked={motion === 'calm'} onChange={() => setPrefs({ motion: 'calm' })} />
            Calm: no fades, glides or strike camera
          </label>
        </div>
        <label className="mt-2 flex items-center gap-1.5">
          <input type="checkbox" checked={demo} onChange={(e) => setPrefs({ demo: e.target.checked })} />
          Run a demo world behind the home screen
        </label>
        <p className="mt-1.5 text-ink/60">Turn the demo off to save battery on a phone.</p>
      </Section>
      <Section title="Your data">
        <p className="mb-2">
          Saves, keys and settings stay in this browser. Openreign has no server and no accounts, so nobody else holds a
          copy.
        </p>
        <Data />
      </Section>
    </Page>
  )
}
