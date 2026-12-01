import {
  Activity,
  ArrowLeftRight,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Gauge,
  Info,
  MapPin,
  ShieldAlert,
  Sparkles,
  Swords,
  Target,
  TrendingUp,
  TriangleAlert,
  Zap,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../services/api'
import type { PredictionResult, Team } from '../types'
import { useApi } from '../hooks/useApi'
import { PageHeader } from '../components/PageHeader'
import { TeamSelect } from '../components/TeamSelect'
import { TeamBadge } from '../components/TeamBadge'
import { ProbabilityBar } from '../components/ProbabilityBar'
import { ConfidencePill } from '../components/ConfidencePill'
import { FormDots } from '../components/FormDots'
import { ErrorState, InlineLoading, PageSkeleton } from '../components/States'
import { cn, dateShort, dateTime, decimal, percent } from '../lib/format'

const PRESETS = [
  { label: 'Celtics vs Knicks', home: 'BOS', away: 'NY' },
  { label: 'Lakers vs Warriors', home: 'LAL', away: 'GS' },
  { label: 'Nuggets vs Thunder', home: 'DEN', away: 'OKC' },
]

export function PredictorPage() {
  const teamsState = useApi('teams', api.teams)
  const modelState = useApi('predictor-model', api.modelPerformance)
  const [searchParams] = useSearchParams()
  const teams = teamsState.data?.teams ?? []
  const [homeId, setHomeId] = useState<number | null>(null)
  const [awayId, setAwayId] = useState<number | null>(null)
  const [result, setResult] = useState<PredictionResult | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  const initialized = useRef(false)

  const teamMap = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams])
  const home = homeId ? teamMap.get(homeId) ?? null : null
  const away = awayId ? teamMap.get(awayId) ?? null : null
  const sameTeam = homeId !== null && homeId === awayId
  const canPredict = Boolean(home && away && !sameTeam && !pending)
  const stale = Boolean(result && (result.home_team.id !== homeId || result.away_team.id !== awayId))
  const modelHeadline = modelState.data?.headline

  useEffect(() => {
    if (!initialized.current && teams.length) {
      const requestedHome = Number(searchParams.get('home'))
      const requestedAway = Number(searchParams.get('away'))
      const boston = teams.find((team) => team.abbreviation === 'BOS')
      const newYork = teams.find((team) => team.abbreviation === 'NY')
      const preferredHome = teams.find((team) => team.id === requestedHome) ?? boston
      const requestedAwayTeam = teams.find((team) => team.id === requestedAway)
      const fallbackAway = preferredHome?.id === newYork?.id ? boston : newYork
      const preferredAway = requestedAwayTeam && requestedAwayTeam.id !== preferredHome?.id
        ? requestedAwayTeam
        : fallbackAway
      if (preferredHome && preferredAway) {
        setHomeId(preferredHome.id)
        setAwayId(preferredAway.id)
      }
      initialized.current = true
    }
  }, [teams, searchParams])

  async function runPrediction(homeTeamId: number, awayTeamId: number, scroll = true) {
    if (homeTeamId === awayTeamId) {
      setError('Choose two different teams — a team cannot play itself.')
      return
    }
    setPending(true)
    setError(null)
    try {
      const prediction = await api.predict(homeTeamId, awayTeamId)
      setResult(prediction)
      if (scroll) {
        window.setTimeout(() => {
          resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 60)
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'The prediction service did not respond.',
      )
    } finally {
      setPending(false)
    }
  }

  function handleSubmit() {
    if (!home || !away) {
      setError('Select a home team and an away team first.')
      return
    }
    if (sameTeam) {
      setError('Choose two different teams — a team cannot play itself.')
      return
    }
    void runPrediction(home.id, away.id)
  }

  function handleSwap() {
    if (!homeId || !awayId) return
    const nextHome = awayId
    const nextAway = homeId
    setHomeId(nextHome)
    setAwayId(nextAway)
    setError(null)
    if (result) void runPrediction(nextHome, nextAway)
  }

  function handlePreset(homeAbbr: string, awayAbbr: string) {
    const nextHome = teams.find((team) => team.abbreviation === homeAbbr)
    const nextAway = teams.find((team) => team.abbreviation === awayAbbr)
    if (!nextHome || !nextAway) return
    setHomeId(nextHome.id)
    setAwayId(nextAway.id)
    void runPrediction(nextHome.id, nextAway.id)
  }

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Matchup predictor · paper only"
        title="Settle the matchup."
        description="Pick any two franchises. The model weighs team strength, form, rest, and home court, then returns a calibrated win probability — not a guarantee."
        actions={
          result ? (
            <div className="chip border-good/20 bg-good/[0.06] text-[#6EDC6E]">
              <CheckCircle2 size={12} /> Prediction logged
            </div>
          ) : (
            <div className="chip">
              <Zap size={12} className="text-accent" /> 30 teams · live ratings
            </div>
          )
        }
      />

      {teamsState.loading && !teams.length ? (
        <PageSkeleton rows={2} />
      ) : teamsState.error && !teams.length ? (
        <ErrorState
          message={`Could not load teams: ${teamsState.error}`}
          onRetry={teamsState.refetch}
        />
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[360px_minmax(0,1fr)] xl:gap-5">
          <div className="space-y-4 xl:sticky xl:top-6">
            <section className="panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3.5">
                <div className="flex items-center gap-2">
                  <Swords size={15} className="text-accent" />
                  <h2 className="font-display text-[18px] font-semibold uppercase tracking-wide text-fog-100">
                    Build the matchup
                  </h2>
                </div>
                <span className="text-[9px] font-semibold uppercase tracking-[0.15em] text-fog-600">
                  Step 1 of 1
                </span>
              </div>

              <div className="space-y-4 p-4">
                <TeamSelect
                  teams={teams}
                  value={homeId}
                  onChange={setHomeId}
                  label="Home team"
                  tone="home"
                  disabledTeamId={awayId}
                />

                <div className="relative flex items-center justify-center">
                  <div className="absolute inset-x-0 top-1/2 h-px bg-white/[0.06]" />
                  <button
                    type="button"
                    onClick={handleSwap}
                    disabled={!homeId || !awayId || pending}
                    className="relative z-10 inline-flex h-8 items-center gap-1.5 rounded-full border border-white/10 bg-ink-850 px-3 text-[10px] font-semibold uppercase tracking-wide text-fog-400 transition hover:border-white/20 hover:text-fog-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowLeftRight size={12} /> Swap sides
                  </button>
                </div>

                <TeamSelect
                  teams={teams}
                  value={awayId}
                  onChange={setAwayId}
                  label="Away team"
                  tone="away"
                  disabledTeamId={homeId}
                />

                {sameTeam && (
                  <p className="flex items-center gap-1.5 text-[11px] text-warning" role="alert">
                    <TriangleAlert size={12} /> Pick two different teams.
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!canPredict}
                  className="btn-primary w-full"
                >
                  {pending ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-950/30 border-t-ink-950" />
                      Calculating…
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} /> {result ? 'Update prediction' : 'Predict winner'}
                    </>
                  )}
                </button>

                <p className="text-center text-[10px] leading-relaxed text-fog-600">
                  Probabilities come from a trained ensemble model. No LLM is used to pick winners.
                </p>
              </div>
            </section>

            <section className="panel p-4">
              <div className="flex items-center gap-2">
                <div className="grid h-7 w-7 place-items-center rounded-md border border-series-blue/20 bg-series-blue/10 text-series-blue">
                  <Gauge size={13} />
                </div>
                <span className="kicker">Model card</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <ModelFact
                  label="Held-out accuracy"
                  value={percent(result?.model.test_accuracy ?? modelHeadline?.accuracy ?? null)}
                />
                <ModelFact
                  label="Log loss"
                  value={decimal(result?.model.test_log_loss ?? modelHeadline?.log_loss ?? null, 3)}
                />
                <ModelFact
                  label="Model"
                  value={result?.model.algorithm ?? modelState.data?.best_model ?? '—'}
                />
                <ModelFact
                  label="Test season"
                  value={result?.model.test_season ?? modelHeadline?.test_season ?? '—'}
                />
              </div>
              <Link
                to="/model"
                className="mt-3 flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[10px] text-fog-500 transition hover:text-fog-300"
              >
                Read the full evaluation
                <TrendingUp size={12} />
              </Link>
            </section>

            {!result && (
              <section className="rounded-2xl border border-white/[0.06] bg-ink-850/50 p-4">
                <div className="kicker mb-2.5">Quick matchups</div>
                <div className="space-y-1.5">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handlePreset(preset.home, preset.away)}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[11px] text-fog-400 transition hover:bg-white/[0.04] hover:text-fog-100"
                    >
                      {preset.label}
                      <Swords size={11} className="text-fog-600" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>

          <div ref={resultRef} className="min-w-0 scroll-mt-6">
            {error && (
              <div className="mb-4">
                <ErrorState message={error} compact onRetry={handleSubmit} />
              </div>
            )}

            {pending && !result && (
              <section className="panel flex min-h-[480px] items-center justify-center">
                <InlineLoading label="Reading team states and scoring the matchup" />
              </section>
            )}

            {!result && !pending && (
              <EmptyPrediction onPreset={handlePreset} home={home} away={away} />
            )}

            {result && (
              <PredictionView
                result={result}
                teams={teamMap}
                stale={stale}
                pending={pending}
                onRefresh={handleSubmit}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function ModelFact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[9px] uppercase tracking-[0.12em] text-fog-600">{label}</div>
      <div className="mt-0.5 truncate text-[12px] font-medium text-fog-200">{value}</div>
    </div>
  )
}

function EmptyPrediction({
  onPreset,
  home,
  away,
}: {
  onPreset: (home: string, away: string) => void
  home: Team | null
  away: Team | null
}) {
  return (
    <section className="panel relative flex min-h-[520px] flex-col items-center justify-center overflow-hidden px-6 py-14 text-center">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(255,107,53,0.08),transparent_55%)]" />
      <div className="relative">
        <div className="mx-auto flex w-fit items-center">
          <TeamBadge team={home ?? { abbreviation: 'H', display_name: 'Home', color: '#3987E5', alternate_color: '#11151D' }} size="xl" />
          <span className="mx-3 font-display text-[22px] font-semibold uppercase text-fog-600">vs</span>
          <TeamBadge team={away ?? { abbreviation: 'A', display_name: 'Away', color: '#D95926', alternate_color: '#11151D' }} size="xl" />
        </div>
        <div className="kicker mt-7 justify-center">Awaiting your call</div>
        <h2 className="display-title mt-2 text-[34px] text-fog-100 sm:text-[40px]">
          Two teams. One probability.
        </h2>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-fog-400">
          Choose a home and away side, then run the model. You&apos;ll get a calibrated win
          probability, a projected score, the factors that moved the line, and a side-by-side
          stat comparison.
        </p>
        <div className="mx-auto mt-6 flex max-w-md flex-wrap justify-center gap-2">
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onPreset(preset.home, preset.away)}
              className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] text-fog-400 transition hover:border-accent/30 hover:text-fog-100"
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[10px] text-fog-600">
          <span className="flex items-center gap-1.5"><Target size={11} /> Calibrated probabilities</span>
          <span className="flex items-center gap-1.5"><Clock3 size={11} /> Pregame features only</span>
          <span className="flex items-center gap-1.5"><ShieldAlert size={11} /> Paper predictions only</span>
        </div>
      </div>
    </section>
  )
}

function PredictionView({
  result,
  teams,
  stale,
  pending,
  onRefresh,
}: {
  result: PredictionResult
  teams: Map<number, Team>
  stale: boolean
  pending: boolean
  onRefresh: () => void
}) {
  const homeRecord = teams.get(result.home_team.id)?.stats
  const awayRecord = teams.get(result.away_team.id)?.stats
  const winnerIsHome = result.predicted_winner.id === result.home_team.id
  const winnerProbability = winnerIsHome
    ? result.home_win_probability
    : result.away_win_probability
  const maxImpact = Math.max(...result.factors.map((factor) => factor.impact), 1)
  const calibration = result.confidence.calibration

  return (
    <div className="space-y-4">
      {stale && (
        <div
          className="flex flex-col gap-2 rounded-xl border border-warning/25 bg-warning/[0.06] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          role="status"
        >
          <span className="flex items-center gap-2 text-[12px] text-fog-200">
            <TriangleAlert size={14} className="shrink-0 text-warning" />
            The matchup changed. This result is for the previous pair.
          </span>
          <button type="button" onClick={onRefresh} disabled={pending} className="btn-secondary h-8 self-start px-3 text-[11px] sm:self-auto">
            {pending ? 'Updating…' : 'Run new prediction'}
          </button>
        </div>
      )}

      <section className="panel relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[260px] opacity-70"
          style={{
            background: `radial-gradient(ellipse at 10% 0%, ${result.home_team.color}55, transparent 55%), radial-gradient(ellipse at 90% 0%, ${result.away_team.color}55, transparent 55%)`,
          }}
        />
        <div className="relative p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">
                <Sparkles size={11} /> Model pick
              </span>
              <ConfidencePill confidence={result.confidence} />
            </div>
            <span className="text-[10px] text-fog-500">
              {result.upcoming_game_date
                ? `Next meeting ${dateShort(result.upcoming_game_date)}`
                : `Generated ${dateTime(result.prediction_timestamp)}`}
            </span>
          </div>

          <div className="mt-6 grid items-center gap-5 sm:grid-cols-[1fr_auto_1fr]">
            <TeamSide
              team={result.home_team}
              record={homeRecord ? `${homeRecord.wins}-${homeRecord.losses}` : null}
              role="Home"
              probability={result.home_win_probability}
              wins={winnerIsHome}
              align="left"
            />

            <div className="order-last text-center sm:order-none">
              <div className="kicker">Projected score</div>
              <div className="mt-1.5 flex items-baseline justify-center gap-3">
                <span className={cn('tabular text-[40px] font-semibold leading-none tracking-tight', winnerIsHome ? 'text-fog-100' : 'text-fog-500')}>
                  {result.predicted_home_score}
                </span>
                <span className="text-lg text-fog-600">–</span>
                <span className={cn('tabular text-[40px] font-semibold leading-none tracking-tight', !winnerIsHome ? 'text-fog-100' : 'text-fog-500')}>
                  {result.predicted_away_score}
                </span>
              </div>
              <div className="mt-2 text-[9px] uppercase tracking-[0.14em] text-fog-600">Home – Away</div>
            </div>

            <TeamSide
              team={result.away_team}
              record={awayRecord ? `${awayRecord.wins}-${awayRecord.losses}` : null}
              role="Away"
              probability={result.away_win_probability}
              wins={!winnerIsHome}
              align="right"
            />
          </div>

          <div className="mt-7 rounded-xl border border-white/[0.08] bg-ink-950/40 p-4">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <div className="kicker">Win probability</div>
                <div className="mt-1 text-[15px] font-medium text-fog-100">
                  <span className="text-accent">{result.predicted_winner.display_name}</span> favored
                </div>
              </div>
              <div className="text-right">
                <span className="tabular text-[26px] font-semibold leading-none text-fog-100">
                  {percent(winnerProbability)}
                </span>
                <div className="mt-1 text-[9px] uppercase tracking-[0.13em] text-fog-500">
                  win probability
                </div>
              </div>
            </div>
            <ProbabilityBar
              homeProbability={result.home_win_probability}
              awayProbability={result.away_win_probability}
              homeLabel={result.home_team.abbreviation}
              awayLabel={result.away_team.abbreviation}
              size="lg"
            />
            <div className="mt-3 flex items-center justify-between gap-3 text-[10px] text-fog-600">
              <span className="flex items-center gap-1"><MapPin size={10} /> {result.home_team.display_name} at home</span>
              <span className="tabular">Probabilities sum to {percent(result.home_win_probability + result.away_win_probability, 0)}</span>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <section className="panel overflow-hidden">
            <PanelHeader
              kicker="Why the model leans this way"
              title="Key factors"
              icon={Activity}
              aside={`${result.factors.length} signals`}
            />
            <div className="space-y-3.5 p-4 sm:p-5">
              {result.factors.map((factor) => {
                const isHome = factor.favors === 'home'
                return (
                  <div key={factor.key}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[12px] font-medium text-fog-200">{factor.label}</span>
                      <span
                        className={cn(
                          'shrink-0 text-[10px] font-semibold',
                          isHome ? 'text-series-blue' : 'text-series-away',
                        )}
                      >
                        {isHome ? 'HOME' : 'AWAY'} · {factor.team} +{decimal(factor.impact, 1)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
                      <div
                        className={cn('h-full rounded-full', isHome ? 'bg-series-blue' : 'bg-series-away')}
                        style={{ width: `${Math.max((factor.impact / maxImpact) * 100, 6)}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[10.5px] leading-relaxed text-fog-500">{factor.detail}</p>
                  </div>
                )
              })}
              <p className="border-t border-white/[0.05] pt-3 text-[9.5px] leading-relaxed text-fog-600">
                Factor edges are directional estimates from a standardized surrogate model, not additive
                percentage points. The calibrated ensemble probability above is the prediction.
              </p>
            </div>
          </section>

          <section className="panel overflow-hidden">
            <PanelHeader kicker="Tale of the tape" title="Stat comparison" icon={Gauge} />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[430px] text-[11px]">
                <thead>
                  <tr className="table-head">
                    <th className="px-4 py-2.5 font-medium">Metric</th>
                    <th className="px-2 py-2.5 text-right font-medium text-series-blue">{result.home_team.abbreviation}</th>
                    <th className="px-4 py-2.5 text-right font-medium text-series-away">{result.away_team.abbreviation}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.comparison.map((row) => (
                    <tr key={row.label} className="table-row">
                      <td className="px-4 py-2.5 text-fog-500">{row.label}</td>
                      <td
                        className={cn(
                          'px-2 py-2.5 text-right tabular',
                          row.favors === 'home' ? 'font-semibold text-fog-100' : 'text-fog-500',
                        )}
                      >
                        {row.home_value}
                        {row.favors === 'home' && <span className="ml-1 text-[8px] text-series-blue">▲</span>}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-2.5 text-right tabular',
                          row.favors === 'away' ? 'font-semibold text-fog-100' : 'text-fog-500',
                        )}
                      >
                        {row.away_value}
                        {row.favors === 'away' && <span className="ml-1 text-[8px] text-series-away">▲</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className="min-w-0 space-y-4">
          <section className="panel overflow-hidden">
            <PanelHeader kicker="Recency check" title="Recent form" icon={TrendingUp} />
            <div className="space-y-4 p-4 sm:p-5">
              {[
                { side: 'Home', team: result.home_team, form: result.recent_form.home },
                { side: 'Away', team: result.away_team, form: result.recent_form.away },
              ].map((row) => (
                <div key={row.side}>
                  <div className="flex items-center gap-2">
                    <TeamBadge team={row.team} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-medium text-fog-200">{row.team.display_name}</div>
                      <div className="text-[10px] text-fog-500">
                        {row.side} · last 10 {row.form.last_10} · {row.form.streak}
                      </div>
                    </div>
                  </div>
                  <FormDots results={row.form.results} className="mt-2" />
                </div>
              ))}
            </div>
          </section>

          <section className="panel overflow-hidden">
            <PanelHeader kicker="Probability check" title="Calibration" icon={Target} />
            <div className="p-4 sm:p-5">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="text-[10px] text-fog-500">Prediction falls in</div>
                  <div className="mt-1 font-display text-[28px] font-semibold uppercase leading-none text-fog-100">
                    {calibration.available
                      ? `${Math.round((calibration.bin_low ?? 0) * 100)}–${Math.round((calibration.bin_high ?? 0) * 100)}%`
                      : 'N/A'}
                  </div>
                </div>
                <span className="chip">{calibration.sample_size} test games</span>
              </div>
              {calibration.available ? (
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
                    <div className="text-[9px] uppercase tracking-wide text-fog-600">Predicted</div>
                    <div className="tabular mt-0.5 text-[17px] font-semibold text-fog-100">
                      {percent(calibration.predicted_rate)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
                    <div className="text-[9px] uppercase tracking-wide text-fog-600">Actually won</div>
                    <div className="tabular mt-0.5 text-[17px] font-semibold text-fog-100">
                      {percent(calibration.observed_rate)}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-[11px] leading-relaxed text-fog-500">
                  Not enough held-out games in this probability band to report an observed rate.
                </p>
              )}
              <p className="mt-3 text-[10px] leading-relaxed text-fog-500">{result.confidence.note}</p>
            </div>
          </section>

          <section className="rounded-2xl border border-warning/20 bg-warning/[0.035] p-4">
            <div className="flex items-center gap-2">
              <ShieldAlert size={14} className="text-warning" />
              <span className="text-[11px] font-semibold text-fog-200">Know the limits</span>
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-fog-400">{result.disclaimer}</p>
            {result.warnings.map((warning) => (
              <p key={warning} className="mt-2 flex gap-1.5 text-[10px] leading-relaxed text-fog-500">
                <Info size={11} className="mt-0.5 shrink-0" /> {warning}
              </p>
            ))}
            {result.upcoming_game_date && (
              <p className="mt-2 flex gap-1.5 text-[10px] leading-relaxed text-fog-500">
                <CalendarClock size={11} className="mt-0.5 shrink-0" />
                Inputs reflect team state through {dateShort(result.data_as_of)}, not a projection to{' '}
                {dateShort(result.upcoming_game_date)}.
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3 text-[9px] text-fog-600">
              <span>Model {result.model.version}</span>
              <span>·</span>
              <span>{result.model.algorithm}</span>
              <span>·</span>
              <span>{result.model.test_games} test games</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

function TeamSide({
  team,
  record,
  role,
  probability,
  wins,
  align,
}: {
  team: PredictionResult['home_team']
  record: string | null
  role: string
  probability: number
  wins: boolean
  align: 'left' | 'right'
}) {
  return (
    <div className={cn('flex items-center gap-3', align === 'right' && 'sm:flex-row-reverse sm:text-right')}>
      <TeamBadge team={team} size="xl" className={cn('transition', !wins && 'opacity-70')} />
      <div className={cn('min-w-0', align === 'right' && 'sm:items-end')}>
        <div className="text-[9px] font-semibold uppercase tracking-[0.16em] text-fog-500">{role}</div>
        <div className="mt-0.5 truncate font-display text-[23px] font-semibold uppercase leading-tight tracking-wide text-fog-100">
          {team.display_name}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-fog-500 sm:justify-start">
          {record && <span className="tabular">{record}</span>}
          <span>·</span>
          <span className="tabular">{percent(probability)} win prob.</span>
        </div>
        {wins && (
          <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-accent/25 bg-accent/10 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.12em] text-accent">
            <CheckCircle2 size={9} /> Projected winner
          </span>
        )}
      </div>
    </div>
  )
}

function PanelHeader({
  kicker,
  title,
  icon: Icon,
  aside,
}: {
  kicker: string
  title: string
  icon: typeof Activity
  aside?: string
}) {
  return (
    <header className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3.5 sm:px-5">
      <div>
        <div className="kicker mb-1">{kicker}</div>
        <h2 className="font-display text-[19px] font-semibold uppercase tracking-wide text-fog-100">{title}</h2>
      </div>
      {aside ? <span className="chip">{aside}</span> : <Icon size={15} className="text-fog-600" />}
    </header>
  )
}
