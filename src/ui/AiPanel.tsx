import { useState } from 'react'
import { signInWithOpenRouter } from '../ai/providers/openrouterAuth.ts'
import { hasWebGpu, webllmModels } from '../ai/providers/webllm.ts'
import { type Connection, allowDownload, configure, connections, isReady, refuseDownload, useAi } from '../store/ai.ts'
import { useSim } from '../store/sim.ts'
import { field } from './parts.tsx'

const label = 'mt-2 block text-[10px] tracking-wider text-ink/60 uppercase'

function Consent() {
  const model = useAi((s) => webllmModels.find((m) => m.id === s.webllmModel))
  return (
    <div className="mb-2 border border-alarm p-2">
      <p>
        The in-browser model weighs {model?.size ?? 'over a gigabyte'}. You look to be on a phone or a metered connection,
        so Openreign waits for your word before it downloads anything.
      </p>
      <div className="mt-1.5 flex gap-1.5">
        <button type="button" onClick={allowDownload} className="border border-ink/50 px-2 py-0.5 hover:bg-ink hover:text-paper">
          Download it
        </button>
        <button type="button" onClick={refuseDownload} className="border border-ink/50 px-2 py-0.5 hover:bg-ink/10">
          Keep the regents
        </button>
      </div>
    </div>
  )
}

function Status() {
  const s = useAi()
  const held = useSim((x) => x.held)
  const world = useSim((x) => x.world)
  if (s.error && s.rule !== 'regent') return <span className="text-alarm">Model error</span>
  if (s.asking) return <span className="text-alarm">Download the model?</span>
  if (s.progress !== null) return <span>Loading model {Math.round(s.progress * 100)}%</span>
  if (held) return <span>Waiting on a council</span>
  if (s.busy.length === 1 && world) return <span>Council of {world.civs[s.busy[0]]?.name}</span>
  if (s.busy.length > 1) return <span>{s.busy.length} councils sitting</span>
  if (s.rule === 'regent' || !isReady(s)) return <span>Regents rule</span>
  return <span>{connections.find((c) => c.id === s.rule)?.label}</span>
}

export function AiSettings({ inline = false }: { inline?: boolean }) {
  const s = useAi()
  const [signing, setSigning] = useState(false)

  async function signIn() {
    setSigning(true)
    try {
      configure({ openrouterKey: await signInWithOpenRouter() })
    } catch (e) {
      useAi.setState({ error: e instanceof Error ? e.message : String(e) })
    } finally {
      setSigning(false)
    }
  }

  return (
    <div
      className={
        inline
          ? 'text-xs'
          : 'absolute top-full right-0 z-20 mt-1 w-80 max-w-[calc(100vw-1rem)] border border-ink/50 bg-paper p-3 text-xs shadow-[2px_2px_0_rgba(42,38,32,0.25)]'
      }
    >
      {s.asking && <Consent />}
      {!inline && <p className="font-serif text-sm">Who rules the realms</p>}
      <div className="mt-1.5 flex flex-col gap-0.5">
        {connections.map((c) => (
          <label key={c.id} className="flex items-center gap-2">
            <input type="radio" name="rule" checked={s.rule === c.id} onChange={() => configure({ rule: c.id as Connection })} />
            {c.label}
          </label>
        ))}
      </div>

      {s.rule === 'regent' && (
        <p className="mt-2 text-ink/70">Rule-based regents govern each realm. No model, no download.</p>
      )}

      {s.rule === 'webllm' && (
        <>
          <span className={label}>Model</span>
          <select value={s.webllmModel} onChange={(e) => configure({ webllmModel: e.target.value })} className={field}>
            {webllmModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}, {m.size}
              </option>
            ))}
          </select>
          <p className="mt-2 text-ink/70">
            {hasWebGpu()
              ? 'Runs on your graphics card. The browser downloads it once and keeps it. Regents rule until it loads.'
              : 'This browser has no WebGPU, so it cannot run a model. Try Chrome or Edge on a desktop.'}
          </p>
        </>
      )}

      {s.rule === 'chrome' && (
        <p className="mt-2 text-ink/70">
          {s.chrome
            ? "Chrome's built-in Gemini Nano is ready."
            : 'This browser does not offer a built-in model. Regents rule instead.'}
        </p>
      )}

      {s.rule === 'openrouter' && (
        <>
          {s.openrouterKey ? (
            <div className="mt-2 flex items-center justify-between">
              <span>Signed in to OpenRouter</span>
              <button type="button" onClick={() => configure({ openrouterKey: '' })} className="underline">
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={signIn}
              disabled={signing}
              className="mt-2 w-full border border-ink/50 py-1 hover:bg-ink hover:text-paper disabled:opacity-50"
            >
              {signing ? 'Waiting for OpenRouter' : 'Sign in with OpenRouter'}
            </button>
          )}
          <span className={label}>Model</span>
          <input
            value={s.openrouterModel}
            onChange={(e) => configure({ openrouterModel: e.target.value })}
            spellCheck={false}
            className={field}
          />
          <p className="mt-2 text-ink/70">
            Calls go from your browser to OpenRouter on your own account. Models ending in :free cost nothing, up to 50
            requests a day.
          </p>
        </>
      )}

      {s.rule === 'custom' && (
        <>
          <span className={label}>Base URL</span>
          <input value={s.customBase} onChange={(e) => configure({ customBase: e.target.value })} spellCheck={false} className={field} />
          <span className={label}>Model</span>
          <input value={s.customModel} onChange={(e) => configure({ customModel: e.target.value })} spellCheck={false} className={field} />
          <span className={label}>Key, if the server wants one</span>
          <input
            type="password"
            value={s.customKey}
            onChange={(e) => configure({ customKey: e.target.value })}
            className={field}
          />
          <p className="mt-2 text-ink/70">
            Any OpenAI-compatible server works: Ollama, LM Studio, Groq, OpenAI. Ollama refuses other sites by default, so
            start it with <code>OLLAMA_ORIGINS={location.origin}</code>. The key stays in this browser.
          </p>
        </>
      )}

      {s.rule !== 'regent' && (
        <>
          <span className={label}>Pacing</span>
          <div className="flex gap-3">
            <label className="flex items-center gap-1.5">
              <input type="radio" checked={s.pacing === 'adaptive'} onChange={() => configure({ pacing: 'adaptive' })} />
              Keep the clock moving
            </label>
            <label className="flex items-center gap-1.5">
              <input type="radio" checked={s.pacing === 'strict'} onChange={() => configure({ pacing: 'strict' })} />
              Wait for each council
            </label>
          </div>
          <span className={label}>Extra instructions for each council</span>
          <textarea
            value={s.prompt}
            onChange={(e) => configure({ prompt: e.target.value.slice(0, 600) })}
            rows={2}
            className={field}
          />
          <p className="mt-2 text-ink/60">On fast-forward the regents rule. Councils return at watch speed.</p>
        </>
      )}
      {s.error && <p className="mt-2 text-alarm">{s.error}</p>}
    </div>
  )
}

export function AiChip() {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`border border-ink/40 px-2 py-1 hover:bg-ink/10 ${open ? 'bg-ink/10' : ''}`}
      >
        <Status />
      </button>
      {open && <AiSettings />}
    </div>
  )
}
