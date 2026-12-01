import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleSlash2,
  Clock3,
  Download,
  FilterX,
  History,
  ListFilter,
  Radio,
  Target,
  XCircle,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { api } from '../services/api'
import { useApi } from '../hooks/useApi'
import type { PredictionHistoryItem } from '../types'
import { PageHeader } from '../components/PageHeader'
import { StatCard } from '../components/StatCard'
import { TeamBadge } from '../components/TeamBadge'
import { ErrorState, EmptyState, PageSkeleton } from '../components/States'
import { cn, dateShort, percent, seasonLabel } from '../lib/format'

const PAGE_SIZE = 20
const SEASONS = [2027, 2026, 2025, 2024, 2023, 2022]

export function PredictionHistoryPage() {
  const [teamId, setTeamId] = useState<number | null>(null)
  const [season, setSeason] = useState<number | null>(2027)
  const [resultFilter, setResultFilter] = useState<'all' | 'correct' | 'incorrect'>('all')
  const [source, setSource] = useState<'all' | 'live' | 'backtest'>('all')
  const [page, setPage] = useState(0)

  const teamsState = useApi('teams', api.teams)
  const summaryState = useApi('prediction-summary', api.predictionSummary)
  const correct = resultFilter === 'all' ? null : resultFilter === 'correct'
  const sourceFilter = source === 'all' ? null : source

  useEffect(() => {
    setPage(0)
  }, [teamId, season, resultFilter, source])

  const { data, error, loading, refetch } = useApi(
    `predictions-${teamId}-${season}-${resultFilter}-${source}-${page}`,
    () =>
      api.predictions({
        teamId,
        season,
        correct,
        source: sourceFilter,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      }),
  )

  const teams = teamsState.data?.teams ?? []
  const summary = summaryState.data
  const total = data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const showPending = season === 2027
  const hasFilters = teamId !== null || season !== 2027 || resultFilter !== 'all' || source !== 'all'

  const currentTeam = useMemo(() => teams.find((team) => team.id === teamId), [teams, teamId])

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Prediction history · paper trail"
        title="Every pick, on record."
        description="Live matchup calls and the held-out backtest, stored with probabilities, confidence, and the eventual result. Nothing is deleted when the model misses."
        actions={
          <div className="chip">
            <History size={12} className="text-accent" /> {data?.total ?? summary?.resolved ?? '—'} records
          </div>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Resolved predictions"
          value={summary ? summary.resolved.toLocaleString() : '—'}
          hint="Backtest + live picks with final scores"
          icon={CheckCircle2}
          accent="blue"
        />
        <StatCard
          label="Correct picks"
          value={summary ? summary.correct.toLocaleString() : '—'}
          hint={summary ? `${summary.resolved - summary.correct} misses logged` : 'Loading'}
          icon={Target}
          accent="aqua"
        />
        <StatCard
          label="Hit rate"
          value={percent(summary?.accuracy ?? null)}
          hint="Across all resolved stored predictions"
          icon={Radio}
          accent="orange"
        />
        <StatCard
          label="Live predictions"
          value={summary ? summary.live_predictions.toLocaleString() : '—'}
          hint="Created in this app, not backfilled"
          icon={Clock3}
          accent="neutral"
        />
      </div>

      <section className="panel mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-3.5 py-3">
          <span className="flex items-center gap-2 text-[11px] font-medium text-fog-300">
            <ListFilter size={13} className="text-fog-500" /> Filter the ledger
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setTeamId(null)
                setSeason(2027)
                setResultFilter('all')
                setSource('all')
              }}
              className="inline-flex items-center gap-1 text-[10px] text-fog-500 transition hover:text-fog-200"
            >
              <FilterX size={11} /> Reset
            </button>
          )}
        </div>
        <div className="grid gap-2.5 p-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="kicker mb-1.5 block">Team</span>
            <select
              value={teamId ?? ''}
              onChange={(event) => setTeamId(event.target.value ? Number(event.target.value) : null)}
              className="input h-9 text-[11px]"
            >
              <option value="">All 30 teams</option>
              {[...teams].sort((a, b) => a.display_name.localeCompare(b.display_name)).map((team) => (
                <option key={team.id} value={team.id}>
                  {team.display_name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="kicker mb-1.5 block">Season</span>
            <select
              value={season ?? ''}
              onChange={(event) => setSeason(event.target.value ? Number(event.target.value) : null)}
              className="input h-9 text-[11px]"
            >
              <option value="">All seasons</option>
              {SEASONS.map((option) => (
                <option key={option} value={option}>
                  {seasonLabel(option)} season
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="kicker mb-1.5 block">Result</span>
            <select
              value={resultFilter}
              onChange={(event) => setResultFilter(event.target.value as typeof resultFilter)}
              className="input h-9 text-[11px]"
            >
              <option value="all">All results</option>
              <option value="correct">Correct only</option>
              <option value="incorrect">Misses only</option>
            </select>
          </label>
          <label className="block">
            <span className="kicker mb-1.5 block">Source</span>
            <select
              value={source}
              onChange={(event) => setSource(event.target.value as typeof source)}
              className="input h-9 text-[11px]"
            >
              <option value="all">All sources</option>
              <option value="live">Live predictions</option>
              <option value="backtest">Backtest</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/[0.05] px-3.5 py-2 text-[10px] text-fog-600">
          <span>
            {loading ? 'Updating…' : `${total.toLocaleString()} matching prediction${total === 1 ? '' : 's'}`}
          </span>
          {currentTeam && <span>· {currentTeam.display_name}</span>}
          {teamId === null && <span>· Both home and away appearances included</span>}
          {showPending && resultFilter === 'all' && <span>· Unplayed picks show as pending</span>}
        </div>
      </section>

      {loading && !data ? (
        <PageSkeleton rows={2} />
      ) : error && !data ? (
        <ErrorState message={`Could not load prediction history: ${error}`} onRetry={refetch} />
      ) : !data || data.predictions.length === 0 ? (
        <section className="panel">
          <EmptyState
            title="No predictions match"
            description="Try widening the filters, or run a fresh matchup to add a live paper pick."
            action={
              <button type="button" onClick={() => { setTeamId(null); setSeason(null); setResultFilter('all'); setSource('all') }} className="btn-secondary">
                Clear filters
              </button>
            }
          />
        </section>
      ) : (
        <>
          <section className="panel hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-[11px]">
                <thead>
                  <tr className="table-head">
                    <th className="py-3 pl-4 pr-2 font-medium">Game date</th>
                    <th className="px-2 py-3 font-medium">Matchup</th>
                    <th className="px-2 py-3 font-medium">Pick</th>
                    <th className="px-2 py-3 text-right font-medium">Probability</th>
                    <th className="px-2 py-3 text-center font-medium">Confidence</th>
                    <th className="px-2 py-3 text-right font-medium">Actual</th>
                    <th className="px-2 py-3 text-center font-medium">Result</th>
                    <th className="py-3 pl-2 pr-4 text-right font-medium">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {data.predictions.map((prediction) => (
                    <HistoryRow key={prediction.id} prediction={prediction} />
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid gap-2.5 sm:grid-cols-2 md:hidden">
            {data.predictions.map((prediction) => (
              <HistoryCard key={prediction.id} prediction={prediction} />
            ))}
          </div>

          <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
            <span className="text-[10px] text-fog-600">
              Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of{' '}
              {total.toLocaleString()} · Page {page + 1} of {pageCount}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 0 || loading}
                onClick={() => setPage((current) => Math.max(0, current - 1))}
                className="btn-secondary h-8 px-3 text-[11px]"
              >
                <ChevronLeft size={13} /> Previous
              </button>
              <button
                type="button"
                disabled={page + 1 >= pageCount || loading}
                onClick={() => setPage((current) => current + 1)}
                className="btn-secondary h-8 px-3 text-[11px]"
              >
                Next <ChevronRight size={13} />
              </button>
            </div>
          </div>
        </>
      )}

      <p className="mt-4 flex items-start gap-1.5 text-[9.5px] leading-relaxed text-fog-600">
        <CircleSlash2 size={11} className="mt-0.5 shrink-0" />
        Accuracy in this ledger reflects stored predictions, including the seeded held-out backtest. It is
        not a guarantee of future performance. Live predictions are timestamped and never edited after the
        result is known.
      </p>
    </div>
  )
}

function pickProbability(prediction: PredictionHistoryItem): number {
  return Math.max(prediction.home_win_probability, prediction.away_win_probability)
}

function MatchupCell({ prediction, compact = false }: { prediction: PredictionHistoryItem; compact?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center -space-x-1.5">
        <TeamBadge team={prediction.away_team} size={compact ? 'xs' : 'sm'} ring={false} />
        <TeamBadge team={prediction.home_team} size={compact ? 'xs' : 'sm'} />
      </div>
      <div className="min-w-0">
        <div className={cn('truncate font-medium text-fog-200', compact ? 'text-[11px]' : 'text-[11.5px]')}>
          {prediction.away_team.abbreviation} <span className="text-fog-600">@</span> {prediction.home_team.abbreviation}
        </div>
        <div className="truncate text-[9px] text-fog-600">
          {prediction.away_team.short_name} at {prediction.home_team.short_name}
        </div>
      </div>
    </div>
  )
}

function HistoryRow({ prediction }: { prediction: PredictionHistoryItem }) {
  return (
    <tr className="table-row">
      <td className="py-2.5 pl-4 pr-2">
        <div className="tabular text-[11px] text-fog-300">{dateShort(prediction.game_date)}</div>
        <div className="text-[9px] uppercase tracking-wide text-fog-600">{seasonLabel(prediction.season)}</div>
      </td>
      <td className="px-2 py-2.5">
        <MatchupCell prediction={prediction} />
      </td>
      <td className="px-2 py-2.5">
        <div className="flex items-center gap-1.5">
          <TeamBadge team={prediction.predicted_winner} size="xs" ring={false} />
          <span className="font-medium text-fog-200">{prediction.predicted_winner.abbreviation}</span>
        </div>
      </td>
      <td className="px-2 py-2.5 text-right">
        <span className="tabular text-[11px] font-semibold text-fog-200">{percent(pickProbability(prediction))}</span>
      </td>
      <td className="px-2 py-2.5 text-center">
        <span
          className={cn(
            'inline-flex rounded-full border px-1.5 py-0.5 text-[8.5px] font-semibold uppercase tracking-wide',
            prediction.confidence_level === 'High' && 'border-good/25 bg-good/[0.08] text-[#6EDC6E]',
            prediction.confidence_level === 'Medium' && 'border-warning/25 bg-warning/[0.08] text-warning',
            prediction.confidence_level === 'Low' && 'border-white/10 bg-white/[0.03] text-fog-400',
          )}
        >
          {prediction.confidence_level}
        </span>
      </td>
      <td className="px-2 py-2.5 text-right">
        {prediction.resolved ? (
          <span className="tabular text-[10px] text-fog-400">
            {prediction.actual_away_score}–{prediction.actual_home_score}
            <span className="ml-1 text-fog-600">A–H</span>
          </span>
        ) : (
          <span className="text-[9px] uppercase tracking-wide text-fog-600">Pending</span>
        )}
      </td>
      <td className="px-2 py-2.5 text-center">
        <ResultBadge correct={prediction.correct} resolved={prediction.resolved} />
      </td>
      <td className="py-2.5 pl-2 pr-4 text-right">
        <SourceBadge source={prediction.source} />
      </td>
    </tr>
  )
}

function HistoryCard({ prediction }: { prediction: PredictionHistoryItem }) {
  return (
    <article className="panel p-3.5">
      <div className="flex items-start justify-between gap-3">
        <MatchupCell prediction={prediction} compact />
        <ResultBadge correct={prediction.correct} resolved={prediction.resolved} />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/[0.05] pt-3">
        <div>
          <div className="text-[8.5px] uppercase tracking-wide text-fog-600">Pick</div>
          <div className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-fog-200">
            <TeamBadge team={prediction.predicted_winner} size="xs" ring={false} />
            {prediction.predicted_winner.abbreviation}
          </div>
        </div>
        <div>
          <div className="text-[8.5px] uppercase tracking-wide text-fog-600">Probability</div>
          <div className="tabular mt-0.5 text-[10px] font-medium text-fog-200">{percent(pickProbability(prediction))}</div>
        </div>
        <div>
          <div className="text-[8.5px] uppercase tracking-wide text-fog-600">Date</div>
          <div className="mt-0.5 text-[10px] text-fog-300">{dateShort(prediction.game_date)}</div>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between text-[9px] text-fog-600">
        <span>{prediction.confidence_level} confidence</span>
        <SourceBadge source={prediction.source} />
      </div>
    </article>
  )
}

function ResultBadge({ correct, resolved }: { correct: boolean | null; resolved: boolean }) {
  if (!resolved || correct === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[8.5px] font-semibold uppercase tracking-wide text-fog-400">
        <Clock3 size={9} /> Pending
      </span>
    )
  }
  return correct ? (
    <span className="inline-flex items-center gap-1 rounded-full border border-good/25 bg-good/[0.08] px-2 py-0.5 text-[8.5px] font-semibold uppercase tracking-wide text-[#6EDC6E]">
      <CheckCircle2 size={9} /> Correct
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.035] px-2 py-0.5 text-[8.5px] font-semibold uppercase tracking-wide text-fog-400">
      <XCircle size={9} /> Miss
    </span>
  )
}

function SourceBadge({ source }: { source: string }) {
  return source === 'live' ? (
    <span className="inline-flex items-center gap-1 text-[8.5px] font-medium uppercase tracking-wide text-accent">
      <Radio size={9} /> Live
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-[8.5px] font-medium uppercase tracking-wide text-fog-600">
      <Download size={9} /> Backtest
    </span>
  )
}
