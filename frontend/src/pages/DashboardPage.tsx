import {
  Activity,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CircleDollarSign,
  Database,
  Flame,
  Gauge,
  ShieldAlert,
  Swords,
  Target,
  XCircle,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../services/api'
import type { Team } from '../types'
import { useApi } from '../hooks/useApi'
import { PageHeader } from '../components/PageHeader'
import { StatCard } from '../components/StatCard'
import { ErrorState, PageSkeleton, EmptyState } from '../components/States'
import { ChartCard } from '../components/ChartCard'
import { PowerRankingChart } from '../components/Charts'
import { GameListItem } from '../components/GameListItem'
import { TeamBadge } from '../components/TeamBadge'
import { cn, dateShort, decimal, percent, signed } from '../lib/format'

export function DashboardPage() {
  const { data, error, loading, refetch } = useApi('dashboard', api.dashboard)

  if (loading && !data) {
    return (
      <>
        <DashboardHeading />
        <PageSkeleton rows={3} />
      </>
    )
  }

  if (error && !data) {
    return (
      <>
        <DashboardHeading />
        <ErrorState message={`Could not load the dashboard: ${error}`} onRetry={refetch} />
      </>
    )
  }

  if (!data) return null

  const leader = [...data.teams]
    .filter((team) => team.stats?.net_rating !== null)
    .sort((a, b) => (b.stats?.net_rating ?? -99) - (a.stats?.net_rating ?? -99))[0]
  const model = data.model.headline
  const league = data.league.averages
  const resolvedAccuracy = data.prediction_accuracy.accuracy
  const topUpcoming = data.upcoming_games.slice(0, 5)
  const topRecent = data.recent_games.slice(0, 5)
  const latestPredictions = data.recent_predictions.slice(0, 5)

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow={`${data.season_label} season · live analytics`}
        title="The board, at a glance."
        description="Team form, ratings, and model output in one place. Every number comes from the local dataset built from public play-by-play results."
        actions={
          <>
            <Link to="/model" className="btn-secondary">
              <Activity size={15} /> Model report
            </Link>
            <Link to="/predict" className="btn-primary">
              <Swords size={16} /> Predict a matchup
            </Link>
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Model test accuracy"
          value={percent(model.accuracy)}
          hint={`${model.games} held-out games · ${model.test_season} season`}
          icon={Target}
          accent="orange"
        />
        <StatCard
          label="League average"
          value={decimal(league.points_per_game, 1)}
          hint={`Points per game · ${decimal(league.pace, 1)} pace · ${percent(league.home_win_pct, 0)} home wins`}
          icon={Gauge}
          accent="blue"
        />
        <StatCard
          label="Top net rating"
          value={signed(leader?.stats?.net_rating ?? null)}
          hint={leader ? `${leader.display_name} · ${leader.stats?.wins}-${leader.stats?.losses} record` : 'No ratings available'}
          icon={Flame}
          accent="aqua"
        />
        <StatCard
          label="Logged predictions"
          value={data.prediction_accuracy.resolved.toLocaleString()}
          hint={
            resolvedAccuracy === null
              ? 'Awaiting resolved games'
              : `${percent(resolvedAccuracy, 1)} correct · ${data.prediction_accuracy.live_predictions} live picks`
          }
          icon={CheckCircle2}
          accent="blue"
        />
      </div>

      <div className="mb-5 grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <ChartCard
          kicker="League landscape"
          title="Net rating leaders"
          description="Point differential per 100 possessions. Bars run left to right from league average; top 10 teams shown."
          chart={<PowerRankingChart teams={data.power_rankings} />}
          table={<PowerTable teams={data.power_rankings.slice(0, 10)} />}
          footer="Source: Basketball Reference advanced team stats, current season to date."
          height="h-[328px]"
        />

        <section className="panel flex flex-col overflow-hidden">
          <header className="flex items-start justify-between border-b border-white/[0.06] px-4 py-4 sm:px-5">
            <div>
              <div className="kicker mb-1.5">Coming up</div>
              <h2 className="font-display text-[21px] font-semibold uppercase tracking-wide text-fog-100">
                Next on the slate
              </h2>
            </div>
            <CalendarClock size={17} className="mt-1 text-fog-600" />
          </header>
          <div className="flex-1 divide-y divide-white/[0.05] px-3 sm:px-4">
            {topUpcoming.length ? (
              topUpcoming.map((game) => <GameListItem key={game.id} game={game} />)
            ) : (
              <EmptyState title="No games scheduled" description="The source has no future games cached for this season." />
            )}
          </div>
          <Link
            to="/predict"
            className="flex items-center justify-between border-t border-white/[0.06] px-4 py-3 text-[11px] font-medium text-fog-400 transition hover:bg-white/[0.025] hover:text-fog-200 sm:px-5"
          >
            Build a prediction for any matchup
            <ArrowRight size={13} />
          </Link>
        </section>
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.9fr)]">
        <section className="panel overflow-hidden">
          <SectionHeader kicker="Latest results" title="Recent finals" icon={CheckCircle2} />
          <div className="divide-y divide-white/[0.05] px-3 sm:px-4">
            {topRecent.length ? (
              topRecent.map((game) => <GameListItem key={game.id} game={game} />)
            ) : (
              <EmptyState title="No results yet" description="Completed games will appear once the season begins." />
            )}
          </div>
        </section>

        <section className="panel overflow-hidden">
          <SectionHeader kicker="Model feed" title="Latest predictions" icon={Activity} />
          <div className="divide-y divide-white/[0.05]">
            {latestPredictions.length ? (
              latestPredictions.map((prediction) => (
                <Link
                  key={prediction.id}
                  to="/history"
                  className="flex items-center gap-3 px-4 py-3 transition hover:bg-white/[0.025]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-medium text-fog-200">
                      {prediction.away_team.abbreviation} <span className="text-fog-600">@</span>{' '}
                      {prediction.home_team.abbreviation}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-fog-500">
                      <span className="tabular">{percent(Math.max(prediction.home_win_probability, prediction.away_win_probability))}</span>
                      <span>on</span>
                      <span className="truncate text-fog-300">{prediction.predicted_winner.display_name}</span>
                    </div>
                  </div>
                  <ResultMark correct={prediction.correct} resolved={prediction.resolved} />
                </Link>
              ))
            ) : (
              <EmptyState
                title="No predictions yet"
                description="Run your first matchup prediction to start the paper trail."
                action={
                  <Link to="/predict" className="btn-secondary">
                    Open predictor
                  </Link>
                }
              />
            )}
          </div>
        </section>

        <section className="panel overflow-hidden">
          <SectionHeader kicker="League pulse" title="Season leaders" icon={Flame} />
          <div className="divide-y divide-white/[0.05] px-4">
            {data.league.leaders.slice(0, 5).map((team, index) => (
              <Link
                key={team.id}
                to={`/teams/${team.id}`}
                className="flex items-center gap-3 py-2.5 transition hover:opacity-90"
              >
                <span className="tabular w-4 text-[11px] text-fog-600">{index + 1}</span>
                <TeamBadge team={team} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium text-fog-200">{team.display_name}</span>
                  <span className="text-[10px] text-fog-500">{team.record} · {percent(team.win_pct, 1)}</span>
                </span>
                <span
                  className={cn(
                    'tabular text-[12px] font-semibold',
                    team.net_rating >= 0 ? 'text-[#6EDC6E]' : 'text-[#F08A8A]',
                  )}
                >
                  {signed(team.net_rating)}
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-3 rounded-2xl border border-white/[0.07] bg-ink-850/70 p-4 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:gap-5 sm:p-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-warning/20 bg-warning/[0.07] text-warning">
          <ShieldAlert size={18} />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-semibold text-fog-200">Read the fine print</span>
            <span className="chip">
              <Database size={11} /> Data through {dateShort(data.data.latest_game_date)}
            </span>
            <span className="chip">
              <CircleDollarSign size={11} /> No wagering
            </span>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-fog-500">
            {data.data.limitations[0] ??
              'Predictions are model estimates, not guarantees. Rosters, injuries, and lineup news are not captured by this dataset.'}{' '}
            Model probabilities are calibrated on historical results and can be wrong.
          </p>
        </div>
        <Link to="/model" className="text-[11px] font-medium text-accent hover:text-accent-soft">
          Methodology <ArrowRight size={11} className="inline" />
        </Link>
      </div>
    </div>
  )
}

function DashboardHeading() {
  return (
    <PageHeader
      eyebrow="2026-27 season · live analytics"
      title="The board, at a glance."
      description="Team form, ratings, and model output in one place."
    />
  )
}

function SectionHeader({
  kicker,
  title,
  icon: Icon,
}: {
  kicker: string
  title: string
  icon: typeof Activity
}) {
  return (
    <header className="flex items-start justify-between border-b border-white/[0.06] px-4 py-4 sm:px-5">
      <div>
        <div className="kicker mb-1.5">{kicker}</div>
        <h2 className="font-display text-[21px] font-semibold uppercase tracking-wide text-fog-100">{title}</h2>
      </div>
      <Icon size={16} className="mt-1 text-fog-600" />
    </header>
  )
}

function PowerTable({ teams }: { teams: Team[] }) {
  return (
    <table className="w-full text-left text-[11px]">
      <thead>
        <tr className="table-head">
          <th className="py-2 pl-2 font-medium">#</th>
          <th className="py-2 font-medium">Team</th>
          <th className="py-2 text-right font-medium">W-L</th>
          <th className="py-2 pr-2 text-right font-medium">Net</th>
        </tr>
      </thead>
      <tbody>
        {teams.map((team, index) => (
          <tr key={team.id} className="table-row">
            <td className="py-2 pl-2 tabular text-fog-600">{index + 1}</td>
            <td className="py-2 text-fog-200">{team.display_name}</td>
            <td className="py-2 text-right tabular text-fog-400">
              {team.stats ? `${team.stats.wins}-${team.stats.losses}` : '—'}
            </td>
            <td className="py-2 pr-2 text-right tabular font-medium text-fog-200">
              {signed(team.stats?.net_rating ?? null)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function ResultMark({ correct, resolved }: { correct: boolean | null; resolved: boolean }) {
  if (!resolved || correct === null) {
    return <span className="chip">Pending</span>
  }
  return correct ? (
    <span className="inline-flex items-center gap-1 rounded-full border border-good/20 bg-good/[0.08] px-2 py-0.5 text-[9px] font-semibold text-[#6EDC6E]">
      <CheckCircle2 size={10} /> HIT
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[9px] font-semibold text-fog-400">
      <XCircle size={10} /> MISS
    </span>
  )
}
