import type { NoiseFunction2D } from 'simplex-noise'

export function round(value: number, places: number): number {
  const k = places === 3 ? 1000 : places === 2 ? 100 : 10
  return Math.round(value * k) / k
}

export function clamp(value: number, lo: number, hi: number): number {
  return value < lo ? lo : value > hi ? hi : value
}

// four octaves, roughly -1..1
export function fbm(noise: NoiseFunction2D, x: number, y: number): number {
  let sum = 0
  let amp = 1
  let freq = 1
  for (let o = 0; o < 4; o++) {
    sum += noise(x * freq, y * freq) * amp
    amp *= 0.5
    freq *= 2
  }
  return sum / 1.875
}
