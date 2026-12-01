import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../lib/format'

interface StatCardProps {
  label: string
  value: ReactNode
  hint?: string
  icon?: LucideIcon
  accent?: 'blue' | 'orange' | 'aqua' | 'neutral'
  className?: string
}

const accents = {
  blue: 'text-series-blue bg-series-blue/10 border-series-blue/20',
  orange: 'text-accent bg-accent/10 border-accent/20',
  aqua: 'text-series-aqua bg-series-aqua/10 border-series-aqua/20',
  neutral: 'text-fog-300 bg-white/[0.04] border-white/10',
} as const

export function StatCard({ label, value, hint, icon: Icon, accent = 'neutral', className }: StatCardProps) {
  return (
    <div className={cn('panel relative overflow-hidden p-4 sm:p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="kicker">{label}</div>
          <div className="stat-value mt-3">{value}</div>
          {hint && <div className="mt-2 text-[11px] leading-snug text-fog-500">{hint}</div>}
        </div>
        {Icon && (
          <div className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg border', accents[accent])}>
            <Icon size={15} strokeWidth={2} />
          </div>
        )}
      </div>
    </div>
  )
}
