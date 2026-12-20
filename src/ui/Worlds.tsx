import { type ChangeEvent, useEffect, useRef, useState } from 'react'
import { engineVersion } from '../engine/config.ts'
import { type ReplayFile, fileName, packReplay, readFile } from '../store/files.ts'
import { type Save, deleteSave, listSaves, putSave } from '../store/saves.ts'
import { autosaveId, currentRun, playRun, startWorld, useSim } from '../store/sim.ts'
import { download } from './download.ts'

const button = 'border border-ink/40 px-2 py-1 hover:bg-ink/10'

function when(time: number): string {
  return new Date(time).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function yearAt(file: ReplayFile): number {
  return file.config.rules.startYear + Math.floor(file.tick / 4)
}

async function exportRun(file: ReplayFile) {
  download(await packReplay(file), `${fileName(file.name)}.openreign.json`)
}

export function SaveButton() {
  const world = useSim((s) => s.world !== null)
  const [state, setState] = useState<'' | 'Saved' | 'Failed'>('')
  const [why, setWhy] = useState('')

  async function save() {
    const run = currentRun()
    if (!run) return
    try {
      await putSave({ ...run, id: Date.now().toString(36), saved: Date.now() })
      setState('Saved')
      setWhy('')
    } catch (e) {
      setState('Failed')
      setWhy(`This browser refused the save: ${e instanceof Error ? e.message : String(e)}`)
    }
    setTimeout(() => setState(''), 2500)
  }

  return (
    <button
      type="button"
      onClick={save}
      disabled={!world}
      title={why || 'Save to this browser'}
      className={`${button} w-14 disabled:opacity-40 ${state === 'Failed' ? 'text-alarm' : ''}`}
    >
      {state || 'Save'}
    </button>
  )
}

export function WorldsPanel({ close, inline = false }: { close: () => void; inline?: boolean }) {
  const [saves, setSaves] = useState<Save[] | null>(null)
  const [imported, setImported] = useState<ReplayFile | null>(null)
  const [note, setNote] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    listSaves().then(setSaves, (e: unknown) => setNote(e instanceof Error ? e.message : String(e)))
  }, [])

  function play(file: ReplayFile, from: 'end' | 'start') {
    playRun(file, from)
    close()
  }

  async function remove(id: string) {
    await deleteSave(id)
    setSaves((list) => list?.filter((s) => s.id !== id) ?? null)
  }

  async function load(e: ChangeEvent<HTMLInputElement>) {
    const blob = e.target.files?.[0]
    e.target.value = ''
    if (!blob) return
    try {
      const file = await readFile(blob)
      if (file.kind === 'scenario') {
        startWorld(file.config)
        close()
        return
      }
      if (file.kind === 'bundle') {
        const now = Date.now()
        await Promise.all(file.saves.map((save, i) => putSave({ ...save, id: (now + i).toString(36), saved: now - i })))
        setSaves(await listSaves())
        setNote(`Added ${file.saves.length} saved worlds.`)
        return
      }
      setImported(file)
      setNote(file.engine === engineVersion ? '' : 'This replay comes from another engine version and may play out differently.')
    } catch (error) {
      setNote(error instanceof Error ? error.message : String(error))
    }
  }

  const running = useSim((s) => s.world !== null)

  function exportCurrent() {
    const run = currentRun()
    if (run) exportRun(run)
  }

  return (
    <div
      className={
        inline
          ? 'text-xs'
          : 'absolute top-full right-0 z-20 mt-1 w-96 max-w-[calc(100vw-1rem)] border border-ink/50 bg-paper p-3 text-xs shadow-[2px_2px_0_rgba(42,38,32,0.25)]'
      }
    >
      {!inline && <p className="font-serif text-sm">Worlds</p>}
      <div className="mt-2 flex gap-1.5">
        <button type="button" disabled={!running} onClick={exportCurrent} className={`${button} disabled:opacity-40`}>
          Export this world
        </button>
        <button type="button" onClick={() => input.current?.click()} className={button}>
          Import a file
        </button>
        <input ref={input} type="file" accept=".json,.gz" onChange={load} className="hidden" />
      </div>
      <p className="mt-1.5 text-ink/60">
        A replay file holds the seed and every decision. It rebuilds the same history without a single model call.
      </p>

      {imported && (
        <div className="mt-2 border border-ink/40 p-2">
          <p className="font-serif text-sm">{imported.name}</p>
          <div className="mt-1.5 flex gap-1.5">
            <button type="button" onClick={() => play(imported, 'end')} className={button}>
              Jump to year {yearAt(imported)}
            </button>
            <button type="button" onClick={() => play(imported, 'start')} className={button}>
              Watch from year {imported.config.rules.startYear}
            </button>
          </div>
        </div>
      )}
      {note && <p className="mt-2 text-alarm">{note}</p>}

      <h3 className="mt-3 mb-1 border-b border-ink/25 pb-0.5 text-[10px] tracking-wider text-ink/60 uppercase">
        Saved in this browser
      </h3>
      {saves === null && <p className="text-ink/60">Reading saves</p>}
      {saves?.length === 0 && <p className="text-ink/60">No saves yet. The Save button keeps the running world here.</p>}
      <ul className="max-h-72 overflow-y-auto">
        {saves?.map((save) => (
          <li key={save.id} className="flex items-baseline gap-2 border-b border-ink/15 py-1">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-serif text-sm">
                {save.id === autosaveId && <span className="mr-1.5 font-sans text-[10px] tracking-wider text-ink/60 uppercase">Last run</span>}
                {save.name}
              </span>
              <span className="text-ink/60">
                Seed {save.config.seed} · {when(save.saved)}
              </span>
            </span>
            <button type="button" onClick={() => play(save, 'end')} className="underline">
              Load
            </button>
            <button type="button" onClick={() => exportRun(save)} className="underline">
              Export
            </button>
            <button type="button" onClick={() => remove(save.id)} className="text-ink/60 underline">
              Delete
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function WorldsMenu() {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(!open)} className={`${button} ${open ? 'bg-ink/10' : ''}`}>
        Worlds
      </button>
      {open && <WorldsPanel close={() => setOpen(false)} />}
    </div>
  )
}
