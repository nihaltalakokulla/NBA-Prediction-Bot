import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Game } from '../types'
import { cn, dateShort } from '../lib/format'
import { TeamBadge } from './TeamBadge'

export function GameListItem({
  game,
  showDate = true,
  compact = false,
}: {
  game: Game
  showDate?: boolean
  compact?: boolean
}) {
  const homeWon = game.completed && game.winner_id === game.home_team.id
  const awayWon = game.completed && game.winner_id === game.away_team.id

  return (
    <div className={cn('group flex items-center gap-3 py-2.5', !compact && 'px-1')}>
      {showDate && (
        <div className="w-[44px] shrink-0">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-fog-500">
            {dateShort(game.date)}
          </div>
          {!game.completed && (
            <div className="mt-0.5 text-[9px] uppercase tracking-wide text-accent/80">Sched</div>
          )}
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-1.5">
        <TeamLine
          team={game.away_team}
          score={game.away_score}
          winner={awayWon}
          completed={game.completed}
          home={false}
        />
        <TeamLine
          team={game.home_team}
          score={game.home_score}
          winner={homeWon}
          completed={game.completed}
          home
        />
      </div>
      <Link
        to={`/teams/${game.home_team.id}`}
        aria-label={`View ${game.home_team.display_name}`}
        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-fog-600 opacity-0 transition hover:bg-white/[0.06] hover:text-fog-200 group-hover:opacity-100 focus:opacity-100"
      >
        <ArrowUpRight size={13} />
      </Link>
    </div>
  )
}

function TeamLine({
  team,
  score,
  winner,
  completed,
  home,
}: {
  team: Game['home_team']
  score: number | null
  winner: boolean
  completed: boolean
  home: boolean
}) {
  return (
    <div className="flex items-center gap-2.5">
      <TeamBadge team={team} size="xs" ring={false} />
      <span
        className={cn(
          'min-w-0 flex-1 truncate text-[12.5px]',
          completed && !winner ? 'text-fog-500' : 'font-medium text-fog-200',
        )}
      >
        {team.display_name}
        {home && (
          <span className="ml-1.5 text-[8px] font-semibold uppercase tracking-[0.1em] text-fog-600">
            vs
          </span>
        )}
      </span>
      {completed ? (
        <span
          className={cn(
            'tabular w-7 text-right text-[13px] font-semibold',
            winner ? 'text-fog-100' : 'text-fog-500',
          )}
        >
          {score ?? '—'}
        </span>
      ) : (
        <span className="text-[9px] uppercase tracking-wider text-fog-600">—</span>
      )}
    </div>
  )
}
