import { ShieldCheck, ShieldAlert, ShieldQuestion } from 'lucide-react'
import type { Confidence } from '../types'
import { cn } from '../lib/format'

const styles = {
  High: {
    wrapper: 'border-good/25 bg-good/[0.08] text-good',
    Icon: ShieldCheck,
  },
  Medium: {
    wrapper: 'border-warning/25 bg-warning/[0.08] text-warning',
    Icon: ShieldAlert,
  },
  Low: {
    wrapper: 'border-white/10 bg-white/[0.04] text-fog-400',
    Icon: ShieldQuestion,
  },
} as const

export function ConfidencePill({ confidence, className }: { confidence: Confidence; className?: string }) {
  const style = styles[confidence.level] ?? styles.Low
  const Icon = style.Icon
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        style.wrapper,
        className,
      )}
    >
      <Icon size={13} strokeWidth={2.2} />
      {confidence.level} confidence
    </span>
  )
}
