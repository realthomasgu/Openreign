export type RngState = [number, number, number, number]

export type Rng = {
  state: RngState
  next(): number
  int(n: number): number
  range(lo: number, hi: number): number
  chance(p: number): boolean
  pick<T>(items: readonly T[]): T
}

function hashSeed(seed: string): RngState {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  const word = () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return h | 0
  }
  return [word(), word(), word(), word()]
}

// sfc32. Pass a state array to resume a stream; the rng mutates it in place.
export function makeRng(seed: string | RngState): Rng {
  const s = typeof seed === 'string' ? hashSeed(seed) : seed
  const next = () => {
    const t = (((s[0] + s[1]) | 0) + s[3]) | 0
    s[3] = (s[3] + 1) | 0
    s[0] = s[1] ^ (s[1] >>> 9)
    s[1] = (s[2] + (s[2] << 3)) | 0
    s[2] = (s[2] << 21) | (s[2] >>> 11)
    s[2] = (s[2] + t) | 0
    return (t >>> 0) / 4294967296
  }
  if (typeof seed === 'string') for (let i = 0; i < 12; i++) next()
  return {
    state: s,
    next,
    int: (n) => Math.floor(next() * n),
    range: (lo, hi) => lo + next() * (hi - lo),
    chance: (p) => next() < p,
    pick: (items) => items[Math.floor(next() * items.length)],
  }
}
