import type { Provider } from '../provider.ts'

type Session = {
  prompt(text: string, options?: { responseConstraint?: object; signal?: AbortSignal }): Promise<string>
  destroy(): void
}
type LanguageModelApi = {
  availability(): Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>
  create(options: {
    initialPrompts: { role: 'system'; content: string }[]
    expectedOutputs: { type: 'text'; languages: string[] }[]
  }): Promise<Session>
}

function api(): LanguageModelApi | null {
  return (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel ?? null
}

// Chrome's built-in Gemini Nano, when the browser ships it
export async function chromeReady(): Promise<boolean> {
  const lm = api()
  if (!lm) return false
  return (await lm.availability().catch(() => 'unavailable')) === 'available'
}

export function chromePrompt(): Provider {
  return {
    serial: true,
    async complete({ system, user, schema, signal }) {
      const lm = api()
      if (!lm) throw new Error('this browser has no built-in model')
      const session = await lm.create({
        initialPrompts: [{ role: 'system', content: system }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      })
      try {
        return await session.prompt(user, { responseConstraint: schema, signal })
      } finally {
        session.destroy()
      }
    },
  }
}
