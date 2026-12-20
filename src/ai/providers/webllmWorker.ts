import { WebWorkerMLCEngineHandler } from '@mlc-ai/web-llm'

const handler = new WebWorkerMLCEngineHandler()
onmessage = (e: MessageEvent) => handler.onmessage(e)
