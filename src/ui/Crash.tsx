import { Component, type ReactNode } from 'react'

export class Crash extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-sm">
        <h1 className="font-serif text-2xl">Openreign hit a fault</h1>
        <p className="mt-3 break-words text-alarm">{error.message}</p>
        <p className="mt-3 text-ink/70">
          Your saves are safe in this browser, and the autosave holds the world you were watching. Reload and press
          Continue to pick up from there.
        </p>
        <button
          type="button"
          onClick={() => location.reload()}
          className="mt-4 border border-ink/50 px-3 py-1 hover:bg-ink hover:text-paper"
        >
          Reload
        </button>
      </div>
    )
  }
}
