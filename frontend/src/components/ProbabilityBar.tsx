import { cn } from '../lib/format'

interface ProbabilityBarProps {
  homeProbability: number
  awayProbability: number
  homeLabel: string
  awayLabel: string
  size?: 'md' | 'lg'
  showValues?: boolean
}

export function ProbabilityBar({
  homeProbability,
  awayProbability,
  homeLabel,
  awayLabel,
  size = 'md',
  showValues = true,
}: ProbabilityBarProps) {
  const homePct = Math.round(homeProbability * 1000) / 10
  const awayPct = Math.round(awayProbability * 1000) / 10

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="truncate text-[10px] font-medium text-series-blue">
          {homeLabel} <span className="tabular ml-0.5 text-[11px] font-semibold text-fog-300">HOME</span>
        </span>
        <span className="truncate text-[10px] font-medium text-series-away">
          <span className="tabular mr-0.5 text-[11px] font-semibold text-fog-300">AWAY</span> {awayLabel}
        </span>
      </div>
      <div
        className={cn(
          'relative flex w-full overflow-hidden rounded-full bg-ink-700',
          size === 'lg' ? 'h-3.5' : 'h-2.5',
        )}
        role="img"
        aria-label={`${homeLabel} ${homePct}% win probability, ${awayLabel} ${awayPct}% win probability`}
      >
        <div
          className="h-full bg-series-blue transition-[width] duration-500 ease-out"
          style={{ width: `${homePct}%` }}
        />
        <div className="h-full w-[2px] shrink-0 bg-ink-900" aria-hidden="true" />
        <div
          className="h-full flex-1 bg-series-away transition-[width] duration-500 ease-out"
          aria-hidden="true"
        />
        <span
          className="absolute inset-y-0 left-1/2 w-px bg-white/25"
          aria-hidden="true"
        />
      </div>
      {showValues && (
        <div className="mt-1.5 flex items-baseline justify-between">
          <span className="tabular text-[15px] font-semibold text-fog-100">{homePct.toFixed(1)}%</span>
          <span className="tabular text-[15px] font-semibold text-fog-100">{awayPct.toFixed(1)}%</span>
        </div>
      )}
    </div>
  )
}
