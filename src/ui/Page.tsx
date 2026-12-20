import { type ReactNode, useEffect } from 'react'

export function Page({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-10 shrink-0 items-center gap-4 border-b border-ink/40 px-3 text-xs">
        <h1 className="font-serif text-lg tracking-wide">Openreign</h1>
        <span className="font-serif text-lg text-ink/60">{title}</span>
        <button
          type="button"
          onClick={onClose}
          title="Esc"
          className="ml-auto border border-ink/40 px-2 py-1 hover:bg-ink hover:text-paper"
        >
          Back
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-4 pb-10 text-sm">{children}</div>
      </div>
    </div>
  )
}
