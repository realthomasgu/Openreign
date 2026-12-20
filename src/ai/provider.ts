export type Request = {
  system: string
  user: string
  schema: Record<string, unknown>
  maxTokens: number
  signal?: AbortSignal
}

export type Provider = {
  // in-browser models answer one request at a time
  serial: boolean
  complete(request: Request): Promise<string>
}
