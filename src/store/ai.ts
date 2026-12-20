import { create } from 'zustand'
import { type Provider, inBrowser } from '../ai/provider.ts'
import { chromePrompt, chromeReady } from '../ai/providers/chromePrompt.ts'
import { openaiCompatible } from '../ai/providers/openaiCompatible.ts'
import { forgetModels, loadWebllm, webllm, webllmModels } from '../ai/providers/webllm.ts'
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
  // the reader agreed to a download on a phone or a metered line
  modelConsent: boolean
}

type Ai = Settings & {
  // in-browser model download, 0 to 1, null when idle
  progress: number | null
  loaded: string
  chrome: boolean
  busy: number[]
  error: string
  // a download waits for the reader's yes
  asking: boolean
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
  modelConsent: false,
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
  asking: false,
}))

useAi.subscribe((s) => {
  const keep: Settings = { ...defaults }
  for (const key of Object.keys(defaults) as (keyof Settings)[]) (keep as Record<string, unknown>)[key] = s[key]
  localStorage.setItem(storeKey, JSON.stringify(keep))
})

export function isReady(s: Ai, connection: string = s.rule): boolean {
  switch (connection) {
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
  return false
}

// regents hold the throne until the chosen model can answer
export function ruleOf(s: Ai): Rule {
  const live = connections.map((c) => c.id).filter((c) => isReady(s, c))
  return { rule: s.rule, live, pacing: s.pacing, custom: s.prompt }
}

// councils meet less often when an in-browser model sits on any throne
export function cadenceFor(realms: { ai?: string }[]): number {
  const rule = useAi.getState().rule
  return [rule, ...realms.map((r) => r.ai ?? '')].some(inBrowser) ? 10 : 5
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

type Line = { saveData?: boolean; type?: string; effectiveType?: string }

// phones and metered lines get asked before a download of a gigabyte or more
function costly(): boolean {
  const line = (navigator as Navigator & { connection?: Line }).connection
  const metered = line?.saveData || line?.type === 'cellular' || /2g|3g/.test(line?.effectiveType ?? '')
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820
  return Boolean(metered || phone)
}

function loadModel() {
  const s = useAi.getState()
  if (!s.modelConsent && costly()) {
    useAi.setState({ asking: true })
    return
  }
  const model = s.webllmModel
  useAi.setState({ progress: 0, error: '', asking: false })
  loadWebllm(model, progress).then(
    () => {
      if (useAi.getState().webllmModel === model) useAi.setState({ loaded: model, progress: null })
    },
    (e: unknown) => useAi.setState({ progress: null, error: e instanceof Error ? e.message : String(e) }),
  )
}

// connections that realms of the running world ask for by name
let named: string[] = []

function wantsModel(s: Ai): boolean {
  return (s.rule === 'webllm' || named.includes('webllm')) && s.loaded !== s.webllmModel && s.progress === null
}

export function allowDownload() {
  useAi.setState({ modelConsent: true, asking: false })
  if (wantsModel(useAi.getState())) loadModel()
}

export function refuseDownload() {
  useAi.setState({ rule: 'regent', asking: false })
}

export function configure(patch: Partial<Settings>) {
  useAi.setState({ ...patch, error: '', asking: false })
  if ((patch.rule || patch.webllmModel) && wantsModel(useAi.getState())) loadModel()
}

export function nameConnections(list: string[]) {
  named = list
  if (wantsModel(useAi.getState())) loadModel()
}

export function setBusy(civ: number, on: boolean) {
  useAi.setState((s) => ({ busy: on ? [...s.busy, civ] : s.busy.filter((c) => c !== civ) }))
}

export function initAi() {
  chromeReady().then((chrome) => useAi.setState({ chrome }))
  if (wantsModel(useAi.getState())) loadModel()
}

// regents take over until the model downloads again
export async function deleteModels() {
  useAi.setState({ loaded: '', progress: null })
  await forgetModels()
}
