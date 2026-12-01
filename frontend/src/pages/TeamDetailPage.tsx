import {
  Activity,
  ArrowLeft,
  CalendarClock,
  Gauge,
  Home,
  MapPin,
  Plane,
  ShieldAlert,
  Swords,
  Target,
  TrendingUp,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../services/api'
import { useApi } from '../hooks/useApi'
import { ChartCard } from '../components/ChartCard'
import { TeamHistoryChart } from '../components/Charts'
import { GameListItem } from '../components/GameListItem'
import { TeamBadge } from '../components/TeamBadge'
import { FormDots } from '../components/FormDots'
import { ErrorState, InlineLoading } from '../components/States'
import { cn, decimal, percent, signed, seasonLabel } from '../lib/format'

export function TeamDetailPage() {
  const { teamId } = useParams()
  const { data, error, loading, refetch } = useApi(`team-${teamId}`, () => api.team(teamId ?? ''))

  if (loading && !data) {
    return (
      <div className="panel flex min-h-[420px] items-center justify-center">
        <InlineLoading label="Loading team profile" />
      </div>
    )
  }

  if ((error && !data) || !data) {
    return (
      <div className="space-y-4">
        <Link to="/teams" className="inline-flex items-center gap-1.5 text-[11px] text-fog-500 hover:text-fog-200">
          <ArrowLeft size={12} /> All teams
        </Link>
        <ErrorState message={`Could not load this team: ${error ?? 'not found'}`} onRetry={refetch} />
      </div>
    )
  }

  const { team, recent_games, upcoming_games, season_history } = data
  const stats = team.stats
  const isEast = team.conference === 'East'

  return (
    <div className="animate-rise">
      <Link
        to="/teams"
        className="mb-4 inline-flex items-center gap-1.5 text-[11px] text-fog-500 transition hover:text-fog-200"
      >
        <ArrowLeft size={12} /> All teams
      </Link>

      <section className="panel relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `linear-gradient(115deg, ${team.color}40 0%, transparent 45%, ${team.alternate_color}20 100%)`,
          }}
        />
        <div className="relative flex flex-col gap-6 p-5 sm:p-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-start gap-4 sm:gap-5">
            <TeamBadge team={team} size="xl" className="sm:h-[92px] sm:w-[92px] sm:rounded-2xl" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="chip">{isEast ? 'Eastern' : 'Western'} Conference</span>
                <span className="chip">#{stats?.conference_rank ?? '—'} seed</span>
                {stats && <span className="chip">{stats.streak} streak</span>}
              </div>
              <h1 className="display-title mt-3 text-[42px] text-fog-100 sm:text-[58px]">
                {team.display_name}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-fog-400">
                <span className="flex items-center gap-1"><MapPin size={11} /> {team.location}</span>
                <span className="flex items-center gap-1"><Activity size={11} /> {seasonLabel(data.season)} season</span>
                <span>League rank #{stats?.league_rank ?? '—'}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-6">
            <div>
              <div className="kicker">Record</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="tabular text-[36px] font-semibold leading-none tracking-tight text-fog-100">
                  {stats ? `${stats.wins}-${stats.losses}` : '—'}
                </span>
                <span className="tabular text-[13px] text-fog-400">{stats ? percent(stats.win_pct) : ''}</span>
              </div>
              {stats && <FormDots results={stats.recent_results} className="mt-2.5" size="md" />}
            </div>
            <div>
              <div className="kicker">Net rating</div>
              <div
                className={cn(
                  'tabular mt-1 text-[36px] font-semibold leading-none tracking-tight',
                  (stats?.net_rating ?? 0) >= 0 ? 'text-[#6EDC6E]' : 'text-[#F08A8A]',
                )}
              >
                {signed(stats?.net_rating ?? null)}
              </div>
              <div className="mt-2 text-[10px] text-fog-500">per 100 possessions</div>
            </div>
            <Link to={`/predict?home=${team.id}`} className="btn-primary h-11 px-5">
              <Swords size={15} /> Predict with {team.abbreviation}
            </Link>
          </div>
        </div>
      </section>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <MetricTile label="Offensive rating" value={decimal(stats?.off_rating ?? null)} icon={Target} accent="blue" />
        <MetricTile label="Defensive rating" value={decimal(stats?.def_rating ?? null)} icon={ShieldAlert} accent="orange" />
        <MetricTile label="Net rating" value={signed(stats?.net_rating ?? null)} icon={Gauge} accent="aqua" />
        <MetricTile label="Pace" value={decimal(stats?.pace ?? null)} icon={Activity} />
        <MetricTile label="Points / game" value={decimal(stats?.points_per_game ?? null)} icon={TrendingUp} />
        <MetricTile label="Points allowed" value={decimal(stats?.opp_points_per_game ?? null)} icon={ShieldAlert} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <ChartCard
            kicker="Franchise arc"
            title="Net rating by season"
            description="Regular-season point differential per 100 possessions. Hover for record; use the table for exact values."
            chart={<TeamHistoryChart history={season_history} />}
            table={<SeasonHistoryTable history={season_history} />}
            height="h-[280px]"
            footer="Basketball Reference advanced ratings · current season is to date."
          />

          <div className="grid gap-4 md:grid-cols-2">
            <section className="panel overflow-hidden">
              <PanelHeader kicker="Last five" title="Recent results" icon={Activity} />
              <div className="divide-y divide-white/[0.05] px-3 sm:px-4">
                {recent_games.slice(0, 5).map((game) => (
                  <GameListItem key={game.id} game={game} />
                ))}
                {!recent_games.length && (
                  <p className="px-3 py-8 text-center text-[11px] text-fog-500">No completed games yet.</p>
                )}
              </div>
            </section>

            <section className="panel overflow-hidden">
              <PanelHeader kicker="Next up" title="Upcoming games" icon={CalendarClock} />
              <div className="divide-y divide-white/[0.05] px-3 sm:px-4">
                {upcoming_games.slice(0, 5).map((game) => (
                  <GameListItem key={game.id} game={game} />
                ))}
                {!upcoming_games.length && (
                  <p className="px-3 py-8 text-center text-[11px] text-fog-500">No future games cached.</p>
                )}
              </div>
            </section>
          </div>
        </div>

        <div className="space-y-4">
          <section className="panel overflow-hidden">
            <PanelHeader kicker="This season" title="Splits & form" icon={Home} />
            <div className="divide-y divide-white/[0.05] px-4">
              <SplitRow label="Home" value={stats?.home_record ?? '—'} icon={Home} />
              <SplitRow label="Away" value={stats?.away_record ?? '—'} icon={Plane} />
              <SplitRow label="Last 10" value={stats?.last10_record ?? '—'} icon={TrendingUp} />
              <SplitRow label="Streak" value={stats?.streak ?? '—'} icon={Activity} />
              <SplitRow label="Point diff" value={signed(stats?.point_diff ?? null)} icon={Gauge} />
              <SplitRow label="SRS" value={signed(stats?.srs ?? null)} icon={Target} />
            </div>
          </section>

          <section className="panel overflow-hidden">
            <PanelHeader kicker="Historical baseline" title="Season log" icon={Gauge} />
            <div className="max-h-[316px] overflow-auto">
              <table className="w-full text-[11px]">
                <thead className="sticky top-0 bg-ink-800">
                  <tr className="table-head">
                    <th className="px-4 py-2 font-medium">Season</th>
                    <th className="px-2 py-2 text-right font-medium">W-L</th>
                    <th className="px-4 py-2 text-right font-medium">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {[...season_history].reverse().map((season) => (
                    <tr key={season.season} className="table-row">
                      <td className="px-4 py-2 text-fog-300">
                        {season.season_label}
                        {season.season === data.season && <span className="ml-1.5 text-[8px] text-accent">NOW</span>}
                      </td>
                      <td className="px-2 py-2 text-right tabular text-fog-400">
                        {season.wins}-{season.losses}
                      </td>
                      <td className={cn('px-4 py-2 text-right tabular font-medium', (season.net_rating ?? 0) >= 0 ? 'text-[#6EDC6E]' : 'text-[#F08A8A]')}>
                        {signed(season.net_rating ?? null)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-2xl border border-white/[0.06] bg-ink-850/60 p-4">
            <div className="flex items-center gap-2 text-[10px] text-fog-500">
              <ShieldAlert size={12} />
              <span>Ratings via {stats?.rating_source ?? 'public advanced stats'}. No injury or lineup data.</span>
            </div>
            <p className="mt-2 text-[9.5px] leading-relaxed text-fog-600">
              Win-loss and scoring come from ESPN schedules. Advanced ratings are joined by season and team;
              small mismatches are possible if the source updates at a different time.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}

function MetricTile({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string
  value: string
  icon: typeof Target
  accent?: 'blue' | 'orange' | 'aqua'
}) {
  const tone =
    accent === 'blue'
      ? 'border-series-blue/20 bg-series-blue/10 text-series-blue'
      : accent === 'orange'
        ? 'border-series-away/20 bg-series-away/10 text-series-away'
        : accent === 'aqua'
          ? 'border-series-aqua/20 bg-series-aqua/10 text-series-aqua'
          : 'border-white/10 bg-white/[0.03] text-fog-400'
  return (
    <div className="panel p-3.5">
      <div className="flex items-start justify-between gap-2">
        <span className="kicker">{label}</span>
        <span className={cn('grid h-6 w-6 shrink-0 place-items-center rounded-md border', tone)}>
          <Icon size={12} />
        </span>
      </div>
      <div className="tabular mt-2.5 text-[24px] font-semibold leading-none tracking-tight text-fog-100">{value}</div>
    </div>
  )
}

function SplitRow({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Home }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <Icon size={13} className="text-fog-600" />
      <span className="flex-1 text-[11px] text-fog-500">{label}</span>
      <span className="tabular text-[12px] font-medium text-fog-200">{value}</span>
    </div>
  )
}

function PanelHeader({ kicker, title, icon: Icon }: { kicker: string; title: string; icon: typeof Activity }) {
  return (
    <header className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3.5">
      <div>
        <div className="kicker mb-1">{kicker}</div>
        <h2 className="font-display text-[19px] font-semibold uppercase tracking-wide text-fog-100">{title}</h2>
      </div>
      <Icon size={15} className="text-fog-600" />
    </header>
  )
}

function SeasonHistoryTable({
  history,
}: {
  history: Array<{
    season: number
    season_label: string
    wins: number
    losses: number
    win_pct: number
    net_rating: number | null
  }>
}) {
  return (
    <table className="w-full text-left text-[11px]">
      <thead>
        <tr className="table-head">
          <th className="py-2 pl-2 font-medium">Season</th>
          <th className="py-2 text-right font-medium">W-L</th>
          <th className="py-2 text-right font-medium">Win %</th>
          <th className="py-2 pr-2 text-right font-medium">Net rating</th>
        </tr>
      </thead>
      <tbody>
        {history.map((season) => (
          <tr key={season.season} className="table-row">
            <td className="py-2 pl-2 text-fog-300">{season.season_label}</td>
            <td className="py-2 text-right tabular text-fog-400">{season.wins}-{season.losses}</td>
            <td className="py-2 text-right tabular text-fog-400">{percent(season.win_pct)}</td>
            <td className="py-2 pr-2 text-right tabular font-medium text-fog-200">{signed(season.net_rating)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
