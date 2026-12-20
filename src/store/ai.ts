import { create } from 'zustand'
import type { Provider } from '../ai/provider.ts'
import { chromePrompt, chromeReady } from '../ai/providers/chromePrompt.ts'
import { openaiCompatible } from '../ai/providers/openaiCompatible.ts'
import { loadWebllm, webllm, webllmModels } from '../ai/providers/webllm.ts'
import type { Pacing, Rule } from '../worker/protocol.ts'

export type Connection = 'regent' | 'webllm' | 'chrome' | 'openrouter' | 'custom'

export const connections: { id: Connection; label: string }[] = [
  { id: 'regent', label: 'Regents' },
  { id: 'webllm', label: 'In-browser model' },
  { id: 'chrome', label: 'Chrome built-in' },
  { id: 'openrouter', label: 'OpenRouter' },
  { id: 'custom', label: 'Custom endpoint' },
]

type Settings = {
  rule: Connection
  webllmModel: string
  openrouterKey: string
  openrouterModel: string
  customBase: string
  customKey: string
  customModel: string
  pacing: Pacing
  prompt: string
}

type Ai = Settings & {
  // in-browser model download, 0 to 1, null when idle
  progress: number | null
  loaded: string
  chrome: boolean
  busy: number[]
  error: string
}

const storeKey = 'openreign.ai'

const defaults: Settings = {
  rule: 'regent',
  webllmModel: webllmModels[0].id,
  openrouterKey: '',
  openrouterModel: 'google/gemma-4-31b-it:free',
  customBase: 'http://localhost:11434/v1',
  customKey: '',
  customModel: 'qwen2.5:3b',
  pacing: 'adaptive',
  prompt: '',
}

function saved(): Partial<Settings> {
  try {
    return JSON.parse(localStorage.getItem(storeKey) ?? '{}')
  } catch {
    return {}
  }
}

export const useAi = create<Ai>(() => ({
  ...defaults,
  ...saved(),
  progress: null,
  loaded: '',
  chrome: false,
  busy: [],
  error: '',
}))

useAi.subscribe((s) => {
  const keep: Settings = { ...defaults }
  for (const key of Object.keys(defaults) as (keyof Settings)[]) (keep as Record<string, unknown>)[key] = s[key]
  localStorage.setItem(storeKey, JSON.stringify(keep))
})

export function isReady(s: Ai): boolean {
  switch (s.rule) {
    case 'regent':
      return true
    case 'webllm':
      return s.loaded === s.webllmModel
    case 'chrome':
      return s.chrome
    case 'openrouter':
      return s.openrouterKey !== ''
    case 'custom':
      return s.customBase.trim() !== '' && s.customModel.trim() !== ''
  }
}

export function inBrowser(rule: string): boolean {
  return rule === 'webllm' || rule === 'chrome'
}

// regents hold the throne until the chosen model can answer
export function ruleOf(s: Ai): Rule {
  const rule = isReady(s) ? s.rule : 'regent'
  return { rule, size: inBrowser(rule) ? 'small' : 'large', pacing: s.pacing, custom: s.prompt }
}

function progress(share: number) {
  useAi.setState({ progress: Math.min(share, 0.99) })
}

export function providerFor(ai: string): Provider | null {
  const s = useAi.getState()
  if (ai === 'webllm') return webllm(s.webllmModel, progress)
  if (ai === 'chrome') return chromePrompt()
  if (ai === 'openrouter') return s.openrouterKey ? openaiCompatible('https://openrouter.ai/api/v1', s.openrouterKey, s.openrouterModel) : null
  if (ai === 'custom') return openaiCompatible(s.customBase, s.customKey, s.customModel)
  return null
}

function loadModel() {
  const model = useAi.getState().webllmModel
  useAi.setState({ progress: 0, error: '' })
  loadWebllm(model, progress).then(
    () => {
      if (useAi.getState().webllmModel === model) useAi.setState({ loaded: model, progress: null })
    },
    (e: unknown) => useAi.setState({ progress: null, error: e instanceof Error ? e.message : String(e) }),
  )
}

export function configure(patch: Partial<Settings>) {
  useAi.setState({ ...patch, error: '' })
  const s = useAi.getState()
  if (s.rule === 'webllm' && s.loaded !== s.webllmModel && (patch.rule || patch.webllmModel)) loadModel()
}

export function setBusy(civ: number, on: boolean) {
  useAi.setState((s) => ({ busy: on ? [...s.busy, civ] : s.busy.filter((c) => c !== civ) }))
}

export function initAi() {
  chromeReady().then((chrome) => useAi.setState({ chrome }))
  if (useAi.getState().rule === 'webllm') loadModel()
}
