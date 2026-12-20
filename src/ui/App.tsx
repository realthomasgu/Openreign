import { useEffect } from 'react'
import { type WorldConfig, defaultConfig, defaultRules } from '../engine/config.ts'
import { mapModes } from '../render/modes.ts'
import { finishOpenRouterSignIn } from '../ai/providers/openrouterAuth.ts'
import { initAi } from '../store/ai.ts'
import { paces, setMode, setPace, startWorld, togglePause, useSim } from '../store/sim.ts'
import { CivList } from './CivList.tsx'
import { Inspector } from './Inspector.tsx'
import { MapCanvas } from './MapCanvas.tsx'
import { Ticker } from './Ticker.tsx'
import { Toasts } from './Toasts.tsx'
import { TopBar } from './TopBar.tsx'

// stands in for the wizard: ?seed=&civs=&provinces=&era=&years=
function configFromUrl(): WorldConfig {
  const query = new URLSearchParams(location.search)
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

function onKey(e: KeyboardEvent) {
  const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select')
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return
  const { rate } = useSim.getState()
  const at = paces.findIndex((p) => p.rate === rate)
  if (e.key === ' ') togglePause()
  else if (e.key === '+' || e.key === '=') setPace(paces[Math.min(paces.length - 1, at + 1)].rate)
  else if (e.key === '-') setPace(paces[Math.max(0, at - 1)].rate)
  else if (mapModes[Number(e.key) - 1]) setMode(mapModes[Number(e.key) - 1].id)
  else return
  e.preventDefault()
}

export default function App() {
  useEffect(() => {
    if (finishOpenRouterSignIn()) return
    initAi()
    startWorld(configFromUrl())
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function reseed(seed: string) {
    const query = new URLSearchParams(location.search)
    query.set('seed', seed)
    history.replaceState(null, '', `?${query}`)
    startWorld(configFromUrl())
  }

  return (
    <div className="flex h-full flex-col">
      <TopBar onSeed={reseed} />
      <div className="flex min-h-0 flex-1">
        <CivList />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <MapCanvas />
            <Toasts />
          </div>
          <Ticker />
        </div>
        <Inspector />
      </div>
    </div>
  )
}
