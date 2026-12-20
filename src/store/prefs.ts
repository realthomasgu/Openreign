import { create } from 'zustand'

type Prefs = {
  // calm skips border fades, army glides and the strike camera
  motion: 'full' | 'calm'
  demo: boolean
}

const storeKey = 'openreign.prefs'

function saved(): Partial<Prefs> {
  try {
    return JSON.parse(localStorage.getItem(storeKey) ?? '{}')
  } catch {
    return {}
  }
}

export const usePrefs = create<Prefs>(() => ({
  motion: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'calm' : 'full',
  demo: true,
  ...saved(),
}))

usePrefs.subscribe((s) => localStorage.setItem(storeKey, JSON.stringify(s)))

export function setPrefs(patch: Partial<Prefs>) {
  usePrefs.setState(patch)
}
