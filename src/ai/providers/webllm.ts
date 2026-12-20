import type { MLCEngineInterface } from '@mlc-ai/web-llm'
import type { Provider } from '../provider.ts'

export const webllmModels = [
  { id: 'Qwen3-1.7B-q4f16_1-MLC', label: 'Qwen 3 1.7B', size: '2.0 GB' },
  { id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', label: 'Qwen 2.5 1.5B', size: '1.6 GB' },
  { id: 'Qwen2.5-3B-Instruct-q4f16_1-MLC', label: 'Qwen 2.5 3B', size: '2.5 GB' },
  { id: 'Llama-3.2-3B-Instruct-q4f16_1-MLC', label: 'Llama 3.2 3B', size: '2.3 GB' },
  { id: 'Qwen3-4B-q4f16_1-MLC', label: 'Qwen 3 4B', size: '3.4 GB' },
]

export function hasWebGpu(): boolean {
  return 'gpu' in navigator
}

let loaded: { model: string; engine: Promise<MLCEngineInterface> } | null = null

// loads in its own worker. The browser caches the weights after the first visit.
export function loadWebllm(model: string, progress: (share: number) => void): Promise<MLCEngineInterface> {
  if (loaded?.model === model) return loaded.engine
  const old = loaded
  const engine = (async () => {
    if (old) await (await old.engine.catch(() => null))?.unload()
    const { CreateWebWorkerMLCEngine, prebuiltAppConfig } = await import('@mlc-ai/web-llm')
    const options = {
      // the Cache API store failed on large shards in testing
      appConfig: { ...prebuiltAppConfig, cacheBackend: 'indexeddb' as const },
      initProgressCallback: (r: { progress: number }) => progress(r.progress),
    }
    const attempt = () => {
      const worker = new Worker(new URL('./webllmWorker.ts', import.meta.url), { type: 'module' })
      return CreateWebWorkerMLCEngine(worker, model, options).catch((e: unknown) => {
        worker.terminate()
        throw e
      })
    }
    // a dropped shard fails the load. Stored shards stay, so a second try resumes.
    return attempt().catch(attempt)
  })()
  loaded = { model, engine }
  engine.catch(() => {
    if (loaded?.engine === engine) loaded = null
  })
  return engine
}

export function webllm(model: string, progress: (share: number) => void): Provider {
  return {
    serial: true,
    async complete({ system, user, schema, maxTokens }) {
      const engine = await loadWebllm(model, progress)
      const reply = await engine.chat.completions.create({
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        max_tokens: maxTokens,
        temperature: 0.7,
        response_format: { type: 'json_object', schema: JSON.stringify(schema) },
        extra_body: { enable_thinking: false },
      })
      return reply.choices[0]?.message.content ?? ''
    },
  }
}

// weights live in IndexedDB, older visits may have used the Cache API
export async function forgetModels() {
  const old = loaded
  loaded = null
  await (await old?.engine.catch(() => null))?.unload()
  for (const name of ['webllm/config', 'webllm/model', 'webllm/wasm']) indexedDB.deleteDatabase(name)
  for (const key of await caches.keys()) if (key.startsWith('webllm')) await caches.delete(key)
}
