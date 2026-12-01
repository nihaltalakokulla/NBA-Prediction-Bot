import type { TeamBrief } from '../types'
import { cn } from '../lib/format'

type BadgeSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

const sizes: Record<BadgeSize, string> = {
  xs: 'h-6 w-6 rounded-md text-[8px]',
  sm: 'h-8 w-8 rounded-lg text-[9px]',
  md: 'h-10 w-10 rounded-[10px] text-[10px]',
  lg: 'h-14 w-14 rounded-xl text-[13px]',
  xl: 'h-[76px] w-[76px] rounded-2xl text-[18px]',
}

interface TeamBadgeProps {
  team: Pick<TeamBrief, 'abbreviation' | 'display_name' | 'color' | 'alternate_color'>
  size?: BadgeSize
  className?: string
  ring?: boolean
}

/**
 * Typographic team mark using ESPN's club colors. Intentionally not an official
 * logo: keeps the app's visual identity original and avoids logo licensing issues.
 */
export function TeamBadge({ team, size = 'md', className, ring = true }: TeamBadgeProps) {
  return (
    <div
      className={cn(
        'relative grid shrink-0 place-items-center overflow-hidden font-display font-semibold uppercase tracking-[0.06em] text-white',
        sizes[size],
        ring && 'ring-1 ring-white/15',
        className,
      )}
      style={{
        background: `linear-gradient(145deg, ${team.color} 0%, ${team.color} 62%, ${team.alternate_color} 165%)`,
        textShadow: '0 1px 2px rgba(0,0,0,0.45)',
      }}
      title={team.display_name}
      aria-label={team.display_name}
    >
      <span className="relative z-10">{team.abbreviation}</span>
      <span
        className="pointer-events-none absolute -right-3 -top-3 h-6 w-6 rotate-45 rounded-sm bg-white/10"
        aria-hidden="true"
      />
      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-white/20" aria-hidden="true" />
    </div>
  )
}
