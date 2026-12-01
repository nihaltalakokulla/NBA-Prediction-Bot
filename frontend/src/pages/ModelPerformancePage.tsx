import {
  Activity,
  Award,
  BarChart3,
  CheckCircle2,
  CircleHelp,
  Database,
  GitBranch,
  ShieldAlert,
  Target,
  TrendingUp,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../services/api'
import { useApi } from '../hooks/useApi'
import type { ModelCandidate } from '../types'
import { PageHeader } from '../components/PageHeader'
import { StatCard } from '../components/StatCard'
import { ChartCard } from '../components/ChartCard'
import {
  CalibrationChart,
  FeatureImportanceChart,
  ModelMetricChart,
  SeasonAccuracyChart,
} from '../components/Charts'
import { ErrorState, PageSkeleton } from '../components/States'
import { dateShort, dateTime, decimal, percent } from '../lib/format'

const METRICS = [
  { key: 'accuracy', label: 'Accuracy' },
  { key: 'log_loss', label: 'Log loss' },
  { key: 'brier', label: 'Brier score' },
  { key: 'roc_auc', label: 'ROC AUC' },
] as const

type MetricKey = (typeof METRICS)[number]['key']

export function ModelPerformancePage() {
  const { data, error, loading, refetch } = useApi('model-performance', api.modelPerformance)
  const [metric, setMetric] = useState<MetricKey>('accuracy')

  if (loading && !data) {
    return (
      <>
        <PageHeader eyebrow="Model performance · held-out evaluation" title="The receipts." />
        <PageSkeleton rows={3} />
      </>
    )
  }

  if (error && !data) {
    return (
      <>
        <PageHeader eyebrow="Model performance · held-out evaluation" title="The receipts." />
        <ErrorState message={`Could not load model metrics: ${error}`} onRetry={refetch} />
      </>
    )
  }

  if (!data) return null

  const h = data.headline
  const training = data.training
  const trainWins = training.home_win_rate_test

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Model performance · held-out evaluation"
        title="The receipts."
        description="No cherry-picked samples. Seasons are split chronologically; the test season is touched once, after model selection and calibration are complete."
        actions={
          <div className="chip">
            <GitBranch size={12} className="text-accent" /> {data.best_model} · v1
          </div>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Test accuracy"
          value={percent(h.accuracy)}
          hint={`${h.games} games · ${h.test_season} season`}
          icon={Target}
          accent="orange"
        />
        <StatCard
          label="Log loss"
          value={decimal(h.log_loss, 3)}
          hint="Lower is better · coin flip = 0.693"
          icon={Activity}
          accent="blue"
        />
        <StatCard
          label="Brier score"
          value={decimal(h.brier, 3)}
          hint="Mean squared probability error"
          icon={BarChart3}
          accent="aqua"
        />
        <StatCard
          label="Calibration error"
          value={percent(h.calibration_error)}
          hint="Weighted gap between predicted and observed"
          icon={CheckCircle2}
          accent="neutral"
        />
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section className="panel overflow-hidden">
          <header className="border-b border-white/[0.06] px-4 py-4 sm:px-5">
            <div className="kicker mb-1.5">Validation protocol</div>
            <h2 className="font-display text-[21px] font-semibold uppercase tracking-wide text-fog-100">
              How the model was tested
            </h2>
          </header>
          <div className="grid gap-px bg-white/[0.05] sm:grid-cols-3">
            <ProtocolStep
              step="01"
              title="Train"
              detail={`${training.train_seasons[0]}–${training.train_seasons[training.train_seasons.length - 1]}`}
              note={`${training.train_games.toLocaleString()} games`}
            />
            <ProtocolStep
              step="02"
              title="Validate"
              detail={`${training.validation_season - 1}-${String(training.validation_season).slice(-2)}`}
              note={`${training.validation_games.toLocaleString()} games · pick + calibrate`}
            />
            <ProtocolStep
              step="03"
              title="Test"
              detail={`${training.test_season - 1}-${String(training.test_season).slice(-2)}`}
              note={`${training.test_games} games · held out`}
            />
          </div>
          <div className="space-y-3 p-4 text-[11px] leading-relaxed text-fog-500 sm:p-5">
            <p className="flex gap-2">
              <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-good" />
              Every feature is computed from information available before tip-off: rolling form, rest,
              Elo snapshots, season-to-date record, and prior-season ratings only.
            </p>
            <p className="flex gap-2">
              <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-good" />
              {data.selection_rule}. After selection, probabilities are calibrated with isotonic
              regression fit on the validation season — never the test season.
            </p>
            <p className="flex gap-2">
              <CircleHelp size={13} className="mt-0.5 shrink-0 text-fog-600" />
              {training.feature_count} pregame features across {training.train_games.toLocaleString()} training
              games. Training window {dateShort(training.train_date_range[0])} – {dateShort(training.train_date_range[1])}.
            </p>
          </div>
        </section>

        <section className="panel flex flex-col overflow-hidden">
          <header className="border-b border-white/[0.06] px-4 py-4 sm:px-5">
            <div className="kicker mb-1.5">Selected model</div>
            <h2 className="font-display text-[21px] font-semibold uppercase tracking-wide text-fog-100">
              {data.best_model}
            </h2>
          </header>
          <div className="flex flex-1 flex-col p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
                <Award size={20} />
              </div>
              <div>
                <div className="text-[13px] font-semibold text-fog-100">Chosen on validation log loss</div>
                <div className="text-[10px] text-fog-500">Not on test performance</div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <MiniMetric label="Precision" value={percent(h.precision)} />
              <MiniMetric label="Recall" value={percent(h.recall)} />
              <MiniMetric label="F1" value={percent(h.f1)} />
              <MiniMetric label="ROC AUC" value={decimal(h.roc_auc, 3)} />
            </div>
            <p className="mt-auto pt-4 text-[10px] leading-relaxed text-fog-600">
              Trained {dateTime(data.trained_at)}. Version <span className="text-fog-500">{data.model_version}</span>.
              {' '}Test-set home win rate: {percent(trainWins)} — a useful no-skill reference.
            </p>
          </div>
        </section>
      </div>

      <div className="mb-5">
        <ChartCard
          kicker="Four candidates, same splits"
          title="Model comparison"
          description="Calibrated validation and untouched test scores. Select a metric; lower log loss and Brier are better."
          chart={<ModelMetricChart candidates={data.candidates} metric={metric} />}
          table={<CandidateTable candidates={data.candidates} best={data.best_model} />}
          actions={
            <select
              value={metric}
              onChange={(event) => setMetric(event.target.value as MetricKey)}
              className="h-8 rounded-lg border border-white/[0.08] bg-ink-900 px-2 text-[10px] font-medium text-fog-300 outline-none"
              aria-label="Comparison metric"
            >
              {METRICS.map((option) => (
                <option key={option.key} value={option.key} className="bg-ink-850">
                  {option.label}
                </option>
              ))}
            </select>
          }
          footer={`Validation: ${training.validation_games.toLocaleString()} games · Test: ${training.test_games} games. Calibration fit on validation only.`}
        />
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <ChartCard
          kicker="Reliability"
          title="Calibration curve"
          description="Predicted probability versus observed home-win rate on the held-out season. Closer to the diagonal is better."
          chart={<CalibrationChart bins={data.calibration} />}
          table={<CalibrationTable bins={data.calibration} />}
          height="h-[300px]"
          footer={`Expected calibration error: ${percent(h.calibration_error)} across ${h.games} test games.`}
        />

        <ChartCard
          kicker="By season"
          title="Accuracy arc"
          description="Every season scored with the same feature recipe. The final two points are validation and the untouched test season."
          chart={<SeasonAccuracyChart seasons={data.by_season} />}
          table={<SeasonTable seasons={data.by_season} />}
          height="h-[300px]"
          footer="In-sample accuracy is shown for context; only validation and test are out-of-sample."
        />
      </div>

      <div className="mb-5 grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <ChartCard
          kicker="What moves the model"
          title="Feature importance"
          description="Impurity-based importance from the selected Random Forest. Correlated features share credit."
          chart={<FeatureImportanceChart features={data.feature_importance} />}
          table={<FeatureTable features={data.feature_importance} />}
          height="h-[380px]"
          footer="Importance describes model behavior, not causal effect. The factors panel on the predictor uses a separate directional surrogate."
        />

        <section className="panel overflow-hidden">
          <header className="border-b border-white/[0.06] px-4 py-4 sm:px-5">
            <div className="kicker mb-1.5">Score projection</div>
            <h2 className="font-display text-[21px] font-semibold uppercase tracking-wide text-fog-100">
              Predicted scores
            </h2>
          </header>
          <div className="space-y-3 p-4 sm:p-5">
            <p className="text-[11px] leading-relaxed text-fog-500">
              Two independent ridge regressions estimate total points and home margin. Scores are
              reconciled so the projected leader always matches the higher win probability.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <ScoreMetric label="Home score MAE" value={decimal(data.score_model.home_score_mae, 1)} />
              <ScoreMetric label="Away score MAE" value={decimal(data.score_model.away_score_mae, 1)} />
              <ScoreMetric label="Margin MAE" value={decimal(data.score_model.margin_mae, 1)} />
              <ScoreMetric label="Total MAE" value={decimal(data.score_model.total_mae, 1)} />
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[10px] leading-relaxed text-fog-500">
              Evaluated on {data.score_model.test_games} held-out games. Treat projected scores as a
              coarse range, not an exact forecast.
            </div>
          </div>
        </section>
      </div>

      <section className="panel overflow-hidden">
        <header className="flex items-center justify-between border-b border-white/[0.06] px-4 py-4 sm:px-5">
          <div>
            <div className="kicker mb-1.5">Limits & provenance</div>
            <h2 className="font-display text-[21px] font-semibold uppercase tracking-wide text-fog-100">
              What this model cannot see
            </h2>
          </div>
          <ShieldAlert size={17} className="text-warning" />
        </header>
        <div className="grid gap-5 p-4 sm:p-5 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-2.5">
            {data.notes.map((note) => (
              <p key={note} className="flex gap-2 text-[11px] leading-relaxed text-fog-500">
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-fog-600" />
                {note}
              </p>
            ))}
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-fog-500">
              <Database size={11} /> Data provenance
            </div>
            <dl className="mt-3 space-y-2 text-[10px]">
              <div className="flex justify-between gap-3">
                <dt className="text-fog-600">Latest game</dt>
                <dd className="text-fog-300">{dateShort(data.data.latest_game_date)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-fog-600">Schedules & results</dt>
                <dd className="text-right text-fog-300">ESPN public API</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-fog-600">Advanced ratings</dt>
                <dd className="text-right text-fog-300">Basketball Reference</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-fog-600">Training games</dt>
                <dd className="tabular text-fog-300">{training.train_games.toLocaleString()}</dd>
              </div>
            </dl>
            <p className="mt-3 border-t border-white/[0.06] pt-3 text-[9.5px] leading-relaxed text-fog-600">
              {data.probability_policy}
            </p>
            <Link
              to="/predict"
              className="mt-3 inline-flex items-center gap-1 text-[10px] font-medium text-accent hover:text-accent-soft"
            >
              Put the model to work <TrendingUp size={11} />
            </Link>
          </div>
        </div>
      </section>

      <p className="mt-4 text-center text-[9.5px] text-fog-600">
        Metrics generated {dateTime(data.trained_at)} · Model {data.model_version} · Paper predictions only
      </p>
    </div>
  )
}

function ProtocolStep({ step, title, detail, note }: { step: string; title: string; detail: string; note: string }) {
  return (
    <div className="bg-ink-800 p-4">
      <div className="flex items-center justify-between">
        <span className="text-[9px] font-semibold tracking-[0.15em] text-fog-600">{step}</span>
        <span className="h-1.5 w-1.5 rounded-full bg-accent/70" />
      </div>
      <div className="mt-1 text-[12px] font-semibold text-fog-200">{title}</div>
      <div className="tabular mt-1 text-[11px] text-fog-300">{detail}</div>
      <div className="mt-0.5 text-[9px] text-fog-600">{note}</div>
    </div>
  )
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
      <div className="text-[9px] uppercase tracking-wide text-fog-600">{label}</div>
      <div className="tabular mt-0.5 text-[16px] font-semibold text-fog-100">{value}</div>
    </div>
  )
}

function ScoreMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/[0.07] bg-ink-900/60 p-3">
      <div className="text-[9px] uppercase tracking-[0.1em] text-fog-600">{label}</div>
      <div className="tabular mt-1 text-[21px] font-semibold text-fog-100">{value}</div>
      <div className="mt-0.5 text-[9px] text-fog-600">points</div>
    </div>
  )
}


function CandidateTable({ candidates, best }: { candidates: ModelCandidate[]; best: string }) {
  const sorted = [...candidates].sort(
    (a, b) => a.calibrated_validation.log_loss - b.calibrated_validation.log_loss,
  )
  return (
    <table className="w-full min-w-[760px] text-left text-[10px]">
      <thead>
        <tr className="table-head">
          <th className="py-2 pl-2 font-medium">Model</th>
          <th className="px-2 py-2 text-right font-medium">Val log loss</th>
          <th className="px-2 py-2 text-right font-medium">Test log loss</th>
          <th className="px-2 py-2 text-right font-medium">Test acc.</th>
          <th className="px-2 py-2 text-right font-medium">Test Brier</th>
          <th className="px-2 py-2 text-right font-medium">Test AUC</th>
          <th className="py-2 pr-2 text-right font-medium">Calibration</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((candidate) => (
          <tr key={candidate.name} className="table-row">
            <td className="py-2 pl-2">
              <span className="flex items-center gap-1.5 text-fog-200">
                {candidate.name}
                {candidate.name === best && (
                  <span className="rounded-full border border-accent/25 bg-accent/10 px-1.5 py-0.5 text-[8px] font-semibold uppercase text-accent">
                    selected
                  </span>
                )}
              </span>
            </td>
            <td className="px-2 py-2 text-right tabular text-fog-300">
              {decimal(candidate.calibrated_validation.log_loss, 3)}
            </td>
            <td className="px-2 py-2 text-right tabular text-fog-300">
              {decimal(candidate.test.log_loss, 3)}
            </td>
            <td className="px-2 py-2 text-right tabular text-fog-300">{percent(candidate.test.accuracy)}</td>
            <td className="px-2 py-2 text-right tabular text-fog-300">{decimal(candidate.test.brier, 3)}</td>
            <td className="px-2 py-2 text-right tabular text-fog-300">{decimal(candidate.test.roc_auc, 3)}</td>
            <td className="py-2 pr-2 text-right text-fog-500">{candidate.calibration_method}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function CalibrationTable({ bins }: { bins: Array<{ bin_low: number; bin_high: number; predicted: number; observed: number; count: number }> }) {
  return (
    <table className="w-full text-left text-[10px]">
      <thead>
        <tr className="table-head">
          <th className="py-2 pl-2 font-medium">Probability bin</th>
          <th className="px-2 py-2 text-right font-medium">Predicted</th>
          <th className="px-2 py-2 text-right font-medium">Observed</th>
          <th className="py-2 pr-2 text-right font-medium">Games</th>
        </tr>
      </thead>
      <tbody>
        {bins.map((bin) => (
          <tr key={`${bin.bin_low}-${bin.bin_high}`} className="table-row">
            <td className="py-2 pl-2 text-fog-300">
              {Math.round(bin.bin_low * 100)}–{Math.round(bin.bin_high * 100)}%
            </td>
            <td className="px-2 py-2 text-right tabular text-fog-400">{percent(bin.predicted)}</td>
            <td className="px-2 py-2 text-right tabular text-fog-300">{percent(bin.observed)}</td>
            <td className="py-2 pr-2 text-right tabular text-fog-400">{bin.count}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function SeasonTable({ seasons }: { seasons: Array<{ season_label: string; sample: string; accuracy: number; log_loss: number; brier: number; games: number }> }) {
  const labels: Record<string, string> = {
    in_sample: 'Train',
    validation: 'Validation',
    test: 'Test',
  }
  return (
    <table className="w-full text-left text-[10px]">
      <thead>
        <tr className="table-head">
          <th className="py-2 pl-2 font-medium">Season</th>
          <th className="px-2 py-2 font-medium">Sample</th>
          <th className="px-2 py-2 text-right font-medium">Acc.</th>
          <th className="px-2 py-2 text-right font-medium">Log loss</th>
          <th className="px-2 py-2 text-right font-medium">Brier</th>
          <th className="py-2 pr-2 text-right font-medium">Games</th>
        </tr>
      </thead>
      <tbody>
        {seasons.map((season) => (
          <tr key={`${season.season_label}-${season.sample}`} className="table-row">
            <td className="py-2 pl-2 text-fog-300">{season.season_label}</td>
            <td className="px-2 py-2 text-fog-500">{labels[season.sample] ?? season.sample}</td>
            <td className="px-2 py-2 text-right tabular text-fog-300">{percent(season.accuracy)}</td>
            <td className="px-2 py-2 text-right tabular text-fog-400">{decimal(season.log_loss, 3)}</td>
            <td className="px-2 py-2 text-right tabular text-fog-400">{decimal(season.brier, 3)}</td>
            <td className="py-2 pr-2 text-right tabular text-fog-400">{season.games.toLocaleString()}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function FeatureTable({ features }: { features: Array<{ feature: string; label: string; importance: number }> }) {
  const sorted = [...features].sort((a, b) => b.importance - a.importance)
  return (
    <table className="w-full text-left text-[10px]">
      <thead>
        <tr className="table-head">
          <th className="py-2 pl-2 font-medium">Feature</th>
          <th className="py-2 font-medium">Key</th>
          <th className="py-2 pr-2 text-right font-medium">Importance</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((feature) => (
          <tr key={feature.feature} className="table-row">
            <td className="py-2 pl-2 text-fog-200">{feature.label}</td>
            <td className="py-2 text-fog-600">{feature.feature}</td>
            <td className="py-2 pr-2 text-right tabular text-fog-300">{percent(feature.importance)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
