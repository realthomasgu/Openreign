import type { Rng } from '../rng.ts'

export type Language = {
  onsets: string[]
  vowels: string[]
  codas: string[]
  bare: number
  closed: number
  placeEndings: string[]
  realmEndings: string[]
}

const consonants = ['p', 't', 'k', 'b', 'd', 'g', 'm', 'n', 'l', 'r', 's', 'v', 'z', 'h', 'f', 'y', 'w']
const clusters = ['th', 'sh', 'kh', 'ch', 'tr', 'dr', 'kr', 'br', 'st', 'sk', 'vl', 'zh', 'gh', 'ts', 'qu']
const vowels = ['a', 'e', 'i', 'o', 'u']
const longVowels = ['ae', 'ai', 'ei', 'ia', 'ou', 'ua', 'io', 'aa', 'ee', 'y']
const codas = ['n', 'r', 'l', 's', 'm', 'th', 'k', 'sh', 't', 'd', 'nd', 'rn', 'x', 'ng', 'st']

function take<T>(rng: Rng, pool: readonly T[], count: number): T[] {
  const rest = [...pool]
  const out: T[] = []
  while (out.length < count && rest.length > 0) out.push(rest.splice(rng.int(rest.length), 1)[0])
  return out
}

export function makeLanguage(rng: Rng): Language {
  const short = take(rng, vowels, 3 + rng.int(3))
  const v = [...short, ...short, ...take(rng, longVowels, rng.int(3))]
  const c = take(rng, codas, 3 + rng.int(4))
  const ending = () => rng.pick(short) + rng.pick(c)
  return {
    onsets: [...take(rng, consonants, 6 + rng.int(5)), ...take(rng, clusters, 1 + rng.int(4))],
    vowels: v,
    codas: c,
    bare: rng.range(0.05, 0.3),
    closed: rng.range(0.15, 0.6),
    placeEndings: [ending(), ending(), rng.pick(short)],
    realmEndings: [ending(), rng.pick(['ia', 'ar', 'or', 'en', 'eth', 'is', 'an', 'ur'])],
  }
}

function syllable(lang: Language, rng: Rng, first: boolean, last: boolean): string {
  const onset = first && rng.chance(lang.bare) ? '' : rng.pick(lang.onsets)
  const coda = rng.chance(last ? lang.closed : lang.closed * 0.3) ? rng.pick(lang.codas) : ''
  return onset + rng.pick(lang.vowels) + coda
}

function stem(lang: Language, rng: Rng, syllables: number): string {
  let out = ''
  for (let i = 0; i < syllables; i++) out += syllable(lang, rng, i === 0, i === syllables - 1)
  return out
}

function join(a: string, b: string): string {
  const isVowel = (ch: string) => 'aeiouy'.includes(ch)
  if (isVowel(a[a.length - 1]) && isVowel(b[0])) return a.slice(0, -1) + b
  return a + b
}

function tidy(word: string, least: number): string | null {
  if (word.length < least || word.length > 9) return null
  if (/(..+)\1/.test(word) || /(.)\1\1/.test(word)) return null
  if (/[aeiouy]{3}/.test(word) || /[^aeiouy]{4}/.test(word)) return null
  return word[0].toUpperCase() + word.slice(1)
}

function coin(taken: Set<string>, least: number, make: () => string): string {
  let word = ''
  for (let i = 0; i < 30; i++) {
    const made = tidy(make(), least)
    if (!made) continue
    word = made
    if (!taken.has(word)) break
  }
  taken.add(word)
  return word
}

export function placeName(lang: Language, rng: Rng, taken: Set<string>): string {
  return coin(taken, 4, () => {
    const base = stem(lang, rng, 1 + rng.int(2))
    return rng.chance(0.6) ? join(base, rng.pick(lang.placeEndings)) : base + syllable(lang, rng, false, true)
  })
}

export function realmName(lang: Language, rng: Rng, taken: Set<string>): string {
  return coin(taken, 5, () => join(stem(lang, rng, 1 + rng.int(2)), rng.pick(lang.realmEndings)))
}

export function personName(lang: Language, rng: Rng, taken: Set<string>): string {
  return coin(taken, 4, () => stem(lang, rng, rng.chance(0.25) ? 3 : 2))
}
