import { cn } from '../lib/format'

interface FormDotsProps {
  results: boolean[] | string[]
  className?: string
  size?: 'sm' | 'md'
}

export function FormDots({ results, className, size = 'sm' }: FormDotsProps) {
  if (!results.length) {
    return <span className="text-xs text-fog-600">No games yet</span>
  }
  return (
    <div className={cn('flex items-center gap-1', className)} aria-label="Last ten results">
      {results.map((result, index) => {
        const won = typeof result === 'boolean' ? result : result === 'W'
        return (
          <span
            key={`${index}-${String(result)}`}
            title={won ? 'Win' : 'Loss'}
            className={cn(
              'grid place-items-center rounded-[4px] border font-semibold leading-none',
              size === 'sm' ? 'h-[18px] w-[18px] text-[8px]' : 'h-5 w-5 text-[9px]',
              won
                ? 'border-good/25 bg-good/10 text-[#6EDC6E]'
                : 'border-white/[0.08] bg-white/[0.035] text-fog-500',
            )}
          >
            {won ? 'W' : 'L'}
          </span>
        )
      })}
    </div>
  )
}
