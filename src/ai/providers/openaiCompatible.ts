import type { Provider } from '../provider.ts'

export function openaiCompatible(base: string, key: string, model: string): Provider {
  const url = `${base.trim().replace(/\/+$/, '')}/chat/completions`
  return {
    serial: false,
    async complete({ system, user, schema, maxTokens, signal }) {
      const res = await fetch(url, {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          ...(key ? { Authorization: `Bearer ${key.trim()}` } : {}),
        },
        body: JSON.stringify({
          model: model.trim(),
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          max_tokens: maxTokens,
          temperature: 0.7,
          response_format: { type: 'json_schema', json_schema: { name: 'council', schema } },
        }),
      })
      if (!res.ok) {
        const text = await res.text()
        let reason = text.slice(0, 160)
        try {
          reason = JSON.parse(text).error?.message ?? reason
        } catch {}
        throw new Error(`${res.status}, ${reason}`)
      }
      const body = (await res.json()) as { choices?: { message?: { content?: string } }[] }
      return String(body.choices?.[0]?.message?.content ?? '')
    },
  }
}
