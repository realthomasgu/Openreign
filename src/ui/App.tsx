import { useCallback, useEffect, useRef, useState } from 'react'
import { type WorldConfig, defaultConfig, defaultRules } from '../engine/config.ts'
import { mapModes } from '../render/modes.ts'
import { finishOpenRouterSignIn } from '../ai/providers/openrouterAuth.ts'
import { initAi } from '../store/ai.ts'
import { usePrefs } from '../store/prefs.ts'
import { paces, setMode, setPace, startWorld, stopWorld, togglePause, useSim } from '../store/sim.ts'
import { rulePresets } from '../worldgen/presets.ts'
import { About } from './About.tsx'
import { CivList } from './CivList.tsx'
import { History } from './History.tsx'
import { type Go, Home } from './Home.tsx'
import { Inspector } from './Inspector.tsx'
import { MapCanvas } from './MapCanvas.tsx'
import { Settings } from './Settings.tsx'
import { Ticker } from './Ticker.tsx'
import { Toasts } from './Toasts.tsx'
import { TopBar } from './TopBar.tsx'
import { Wizard } from './Wizard.tsx'

type Screen = Go | 'home' | 'history'

// ?seed=&civs=&provinces=&era=&years= skips the home screen
function configFromUrl(): WorldConfig | null {
  const query = new URLSearchParams(location.search)
  if (![...query.keys()].length) return null
  const pick = (key: string, fallback: number, lo: number, hi: number) => {
    const value = Number(query.get(key) ?? NaN)
    return Number.isFinite(value) ? Math.max(lo, Math.min(hi, Math.round(value))) : fallback
  }
  return {
    ...defaultConfig,
    seed: query.get('seed') || defaultConfig.seed,
    civs: pick('civs', defaultConfig.civs, 2, 16),
    provinces: pick('provinces', defaultConfig.provinces, 300, 1500),
    councilYears: 0,
    rules: {
      ...defaultRules,
      startEra: pick('era', 0, 0, 6),
      endYear: pick('years', defaultRules.endYear, 10, 10000),
    },
  }
}

// a busy world in the Iron Age, so borders move while the menu is open
function demoConfig(): WorldConfig {
  const war = rulePresets.find((p) => p.id === 'war')!.patch
  return {
    ...defaultConfig,
    seed: Math.random().toString(36).slice(2, 8),
    civs: 10,
    rules: { ...defaultRules, ...war, startEra: 1, endYear: 1500 },
  }
}

function startDemo() {
  startWorld(demoConfig(), { demo: true, rate: paces[2].rate })
}

function onKey(e: KeyboardEvent, openHistory: () => void) {
  const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select')
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return
  const { rate } = useSim.getState()
  const at = paces.findIndex((p) => p.rate === rate)
  if (e.key === ' ') togglePause()
  else if (e.key === '+' || e.key === '=') setPace(paces[Math.min(paces.length - 1, at + 1)].rate)
  else if (e.key === '-') setPace(paces[Math.max(0, at - 1)].rate)
  else if (mapModes[Number(e.key) - 1]) setMode(mapModes[Number(e.key) - 1].id)
  else if (e.key === 'h' || e.key === 'H') openHistory()
  else return
  e.preventDefault()
}

function Failure({ onNew }: { onNew: () => void }) {
  const failure = useSim((s) => s.failure)
  if (!failure) return null
  return (
    <div className="absolute inset-x-2 top-2 z-30 border border-alarm bg-paper p-3 text-xs md:right-auto md:w-[28rem]">
      <p className="font-serif text-base text-alarm">The simulation stopped</p>
      <p className="mt-1 break-words">{failure}</p>
      <p className="mt-1 text-ink/70">Your last autosave holds the world up to a few seconds before this.</p>
      <div className="mt-2 flex gap-1.5">
        <button type="button" onClick={() => location.reload()} className="border border-ink/50 px-2 py-1 hover:bg-ink/10">
          Reload
        </button>
        <button type="button" onClick={onNew} className="border border-ink/50 px-2 py-1 hover:bg-ink/10">
          New world
        </button>
      </div>
    </div>
  )
}

function WorldScreen({ go }: { go: (next: Screen) => void }) {
  const [realms, setRealms] = useState(false)
  return (
    <div className="flex h-full flex-col">
      <TopBar onHome={() => go('home')} onNew={() => go('wizard')} onHistory={() => go('history')} />
      <div className="relative flex min-h-0 flex-1">
        <CivList open={realms} onPick={() => setRealms(false)} />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <MapCanvas />
            <Toasts />
            <button
              type="button"
              onClick={() => setRealms(!realms)}
              className="absolute top-2 left-2 z-10 border border-ink/40 bg-paper px-2 py-1 text-xs md:hidden"
            >
              {realms ? 'Hide realms' : 'Realms'}
            </button>
            <Failure onNew={() => go('wizard')} />
          </div>
          <Ticker />
        </div>
        <Inspector />
      </div>
    </div>
  )
}

export default function App() {
  const [screen, setScreen] = useState<Screen>(() => (configFromUrl() ? 'world' : 'home'))
  const back = useRef<Screen>('home')
  const ready = useSim((s) => s.world !== null)
  const done = useSim((s) => s.done)
  const wantDemo = usePrefs((s) => s.demo)
  // the clock stops while the wizard or the history is open and runs again after
  const stopped = useRef(false)

  useEffect(() => {
    if (finishOpenRouterSignIn()) return
    initAi()
    const config = configFromUrl()
    if (config) startWorld(config)
  }, [])

  // the demo starts on the home screen and starts over when it ends
  useEffect(() => {
    const s = useSim.getState()
    if (!wantDemo && s.demo) stopWorld()
    else if (wantDemo && screen === 'home' && (!s.world || (s.demo && s.done))) startDemo()
  }, [screen, wantDemo, done])

  const go = useCallback(
    (next: Screen) => {
      if (next === 'history' && !useSim.getState().world) return
      if (next === 'wizard' || next === 'history') {
        const { paused, done } = useSim.getState()
        stopped.current = !paused && !done
        if (stopped.current) togglePause()
      }
      if (next !== 'history') back.current = screen === 'world' ? 'world' : 'home'
      setScreen(next)
    },
    [screen],
  )

  const close = useCallback(
    (started = false) => {
      if (!started && stopped.current) togglePause()
      stopped.current = false
      setScreen(started ? 'world' : screen === 'history' ? 'world' : back.current)
    },
    [screen],
  )

  useEffect(() => {
    if (screen !== 'world') return
    const handle = (e: KeyboardEvent) => onKey(e, () => go('history'))
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [screen, go])

  if (screen === 'wizard') {
    const s = useSim.getState()
    const config = (!s.demo && s.world?.config) || configFromUrl() || defaultConfig
    return <Wizard start={{ ...config, councilYears: 0 }} onClose={close} />
  }
  if (screen === 'history' && ready) return <History onClose={close} />
  if (screen === 'settings') return <Settings onClose={() => close()} />
  if (screen === 'about') return <About onClose={() => close()} />
  if (screen === 'home') return <Home go={go} />
  return <WorldScreen go={go} />
}
