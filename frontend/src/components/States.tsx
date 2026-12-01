import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'

export function PageSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading content">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="panel h-[118px] p-5">
            <div className="skeleton h-2.5 w-20 rounded" />
            <div className="skeleton mt-5 h-7 w-28 rounded" />
            <div className="skeleton mt-3 h-2 w-16 rounded" />
          </div>
        ))}
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="panel p-5">
          <div className="skeleton h-3 w-36 rounded" />
          <div className="skeleton mt-5 h-40 w-full rounded-lg opacity-60" />
        </div>
      ))}
    </div>
  )
}

export function InlineLoading({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-sm text-fog-400" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/15 border-t-accent" />
      {label}…
    </div>
  )
}

export function ErrorState({
  message,
  onRetry,
  compact = false,
}: {
  message: string
  onRetry?: () => void
  compact?: boolean
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-xl border border-critical/20 bg-critical/[0.04] text-center ${
        compact ? 'px-5 py-7' : 'panel px-6 py-14'
      }`}
      role="alert"
    >
      <div className="grid h-10 w-10 place-items-center rounded-full border border-critical/25 bg-critical/10 text-[#F08A8A]">
        <AlertTriangle size={18} />
      </div>
      <p className="mt-3 max-w-md text-sm text-fog-300">{message}</p>
      {onRetry && (
        <button className="btn-secondary mt-4" onClick={onRetry}>
          <RefreshCw size={14} /> Try again
        </button>
      )}
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-white/[0.03] text-fog-500">
        <Inbox size={19} />
      </div>
      <h3 className="mt-3 font-display text-xl font-semibold uppercase tracking-wide text-fog-200">
        {title}
      </h3>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-fog-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
