import { BarChart3, Table2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cn } from '../lib/format'

interface ChartCardProps {
  title: string
  description?: string
  kicker?: string
  chart: ReactNode
  table: ReactNode
  actions?: ReactNode
  footer?: ReactNode
  className?: string
  height?: string
  defaultView?: 'chart' | 'table'
}

/**
 * Shared chart chrome. Every chart ships with a table view so the same numbers
 * are available without relying on hover, color, or a pointing device.
 */
export function ChartCard({
  title,
  description,
  kicker,
  chart,
  table,
  actions,
  footer,
  className,
  height = 'h-[300px]',
  defaultView = 'chart',
}: ChartCardProps) {
  const [view, setView] = useState<'chart' | 'table'>(defaultView)

  return (
    <section className={cn('panel overflow-hidden', className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-4 py-4 sm:px-5">
        <div className="min-w-0">
          {kicker && <div className="kicker mb-1.5">{kicker}</div>}
          <h2 className="font-display text-[21px] font-semibold uppercase tracking-wide text-fog-100">
            {title}
          </h2>
          {description && (
            <p className="mt-1 max-w-xl text-[12px] leading-relaxed text-fog-500">{description}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          <div
            className="flex rounded-lg border border-white/[0.08] bg-ink-900/80 p-0.5"
            role="group"
            aria-label={`${title} view`}
          >
            <button
              type="button"
              onClick={() => setView('chart')}
              aria-pressed={view === 'chart'}
              className={cn(
                'grid h-7 w-8 place-items-center rounded-md transition',
                view === 'chart' ? 'bg-white/[0.09] text-fog-100' : 'text-fog-500 hover:text-fog-300',
              )}
              title="Chart view"
            >
              <BarChart3 size={14} />
              <span className="sr-only">Chart view</span>
            </button>
            <button
              type="button"
              onClick={() => setView('table')}
              aria-pressed={view === 'table'}
              className={cn(
                'grid h-7 w-8 place-items-center rounded-md transition',
                view === 'table' ? 'bg-white/[0.09] text-fog-100' : 'text-fog-500 hover:text-fog-300',
              )}
              title="Table view"
            >
              <Table2 size={14} />
              <span className="sr-only">Table view</span>
            </button>
          </div>
        </div>
      </header>
      <div className="px-3 py-4 sm:px-4">
        {view === 'chart' ? (
          <div className={cn('w-full', height)}>{chart}</div>
        ) : (
          <div className="max-h-[330px] overflow-auto">{table}</div>
        )}
      </div>
      {footer && (
        <div className="border-t border-white/[0.05] px-4 py-2.5 text-[10px] leading-relaxed text-fog-600 sm:px-5">
          {footer}
        </div>
      )}
    </section>
  )
}

export function ChartLegend({
  items,
  className,
}: {
  items: Array<{ label: string; color: string; dashed?: boolean }>
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1.5 px-2 pb-1', className)}>
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5 text-[10px] text-fog-400">
          <span
            className="inline-block h-[3px] w-4 rounded-full"
            style={{
              background: item.dashed
                ? `repeating-linear-gradient(90deg, ${item.color} 0 3px, transparent 3px 5px)`
                : item.color,
            }}
          />
          {item.label}
        </span>
      ))}
    </div>
  )
}
