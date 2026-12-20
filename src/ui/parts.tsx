import type { ReactNode } from 'react'

export function Heading({ children }: { children: ReactNode }) {
  return (
    <h3 className="mt-3 mb-1 border-b border-ink/25 pb-0.5 text-[10px] tracking-wider text-ink/60 uppercase">
      {children}
    </h3>
  )
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-px">
      <span className="shrink-0 text-ink/60">{label}</span>
      <span className="min-w-0 truncate text-right tabular-nums">{children}</span>
    </div>
  )
}

// share runs 0 to 1. Past 1 the bar fills and turns red.
export function Bar({ label, share, text }: { label: string; share: number; text?: string }) {
  const over = share > 1
  return (
    <div className="flex items-center gap-2 py-px">
      <span className="w-24 shrink-0 text-ink/60">{label}</span>
      <span className="h-1.5 flex-1 bg-ink/10">
        <span
          className={`block h-full ${over ? 'bg-alarm' : 'bg-ink/70'}`}
          style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }}
        />
      </span>
      <span className="w-9 text-right tabular-nums">{text ?? `${Math.round(share * 100)}%`}</span>
    </div>
  )
}

export function Swatch({ colour }: { colour: string }) {
  return <span className="mr-1.5 inline-block size-2.5 shrink-0 align-[-1px]" style={{ background: colour }} />
}
