import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type {
  CalibrationBin,
  FeatureImportance,
  ModelCandidate,
  SeasonMetric,
  Team,
} from '../types'
import { CHART, SERIES } from '../lib/colors'
import { decimal, percent, signed } from '../lib/format'

interface TooltipEntry {
  name?: string
  value?: number | string
  color?: string
  payload?: Record<string, unknown>
}

interface ChartTooltipProps {
  active?: boolean
  payload?: TooltipEntry[]
  label?: string | number
  valueFormatter?: (value: number, entry: TooltipEntry) => string
  labelFormatter?: (label: string | number) => string
}

function ChartTooltip({ active, payload, label, valueFormatter, labelFormatter }: ChartTooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-white/15 bg-ink-950/95 px-3 py-2.5 shadow-xl backdrop-blur">
      {label !== undefined && (
        <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-fog-500">
          {labelFormatter ? labelFormatter(label) : label}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, index) => {
          const numeric = typeof entry.value === 'number' ? entry.value : Number(entry.value)
          return (
            <div key={`${entry.name}-${index}`} className="flex items-center justify-between gap-5 text-[11px]">
              <span className="flex items-center gap-1.5 text-fog-400">
                <span
                  className="h-[7px] w-[7px] rounded-full"
                  style={{ background: entry.color ?? CHART.blue }}
                />
                {entry.name}
              </span>
              <span className="tabular font-semibold text-fog-100">
                {Number.isFinite(numeric)
                  ? valueFormatter
                    ? valueFormatter(numeric, entry)
                    : decimal(numeric)
                  : String(entry.value ?? '—')}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const axisTick = { fill: CHART.text, fontSize: 10 }
const axisLine = { stroke: CHART.axis }
const grid = <CartesianGrid stroke={CHART.grid} strokeWidth={1} vertical={false} />

const legendStyle = {
  fontSize: 10,
  color: CHART.textStrong,
  paddingBottom: 6,
}

export function PowerRankingChart({ teams }: { teams: Team[] }) {
  const data = teams
    .filter((team) => team.stats?.net_rating !== null && team.stats?.net_rating !== undefined)
    .sort((a, b) => (b.stats?.net_rating ?? 0) - (a.stats?.net_rating ?? 0))
    .slice(0, 10)
    .reverse()
    .map((team) => ({
      name: team.abbreviation,
      full: team.display_name,
      net: team.stats?.net_rating ?? 0,
      conference: team.conference,
    }))

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 0, bottom: 0 }}>
        {grid}
        <XAxis type="number" tick={axisTick} axisLine={axisLine} tickLine={false} tickFormatter={(v) => signed(v, 0)} />
        <YAxis
          type="category"
          dataKey="name"
          width={38}
          tick={{ ...axisTick, fontWeight: 600 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          cursor={{ fill: 'rgba(255,255,255,0.03)' }}
          content={
            <ChartTooltip
              valueFormatter={(value, entry) =>
                `${signed(value)} · ${(entry.payload as { full?: string })?.full ?? ''}`
              }
            />
          }
        />
        <ReferenceLine x={0} stroke={CHART.axis} />
        <Bar dataKey="net" name="Net rating" radius={[0, 3, 3, 0]} barSize={13} isAnimationActive={false}>
          {data.map((row) => (
            <Cell key={row.name} fill={row.conference === 'East' ? SERIES.home : SERIES.away} />
          ))}
        </Bar>
        <Legend
          verticalAlign="top"
          align="right"
          height={24}
          iconType="circle"
          iconSize={7}
          wrapperStyle={legendStyle}
          payload={[
            { value: 'East', type: 'circle', color: SERIES.home, id: 'east' },
            { value: 'West', type: 'circle', color: SERIES.away, id: 'west' },
          ]}
        />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function CalibrationChart({ bins }: { bins: CalibrationBin[] }) {
  const data = bins.map((bin) => ({
    ...bin,
    ideal: bin.bin_center,
    label: `${Math.round(bin.bin_low * 100)}–${Math.round(bin.bin_high * 100)}%`,
  }))

  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 8, right: 16, left: -10, bottom: 0 }}>
        {grid}
        <XAxis
          type="number"
          dataKey="predicted"
          domain={[0, 1]}
          ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]}
          tick={axisTick}
          axisLine={axisLine}
          tickLine={false}
          tickFormatter={(v) => `${Math.round(Number(v) * 100)}%`}
          label={{ value: 'Predicted home win probability', position: 'insideBottom', offset: -2, fill: CHART.muted, fontSize: 9 }}
        />
        <YAxis
          type="number"
          domain={[0, 1]}
          ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]}
          tick={axisTick}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${Math.round(Number(v) * 100)}%`}
        />
        <Tooltip
          cursor={{ stroke: CHART.axis, strokeDasharray: '3 3' }}
          content={
            <ChartTooltip
              labelFormatter={(value) => `Bin ${data.find((d) => d.predicted === value)?.label ?? ''}`}
              valueFormatter={(value, entry) =>
                entry.name === 'Games'
                  ? String(Math.round(value))
                  : percent(value)
              }
            />
          }
        />
        <Line
          type="linear"
          dataKey="ideal"
          name="Perfect calibration"
          stroke={CHART.axis}
          strokeWidth={1.5}
          strokeDasharray="4 4"
          dot={false}
          isAnimationActive={false}
        />
        <Line
          type="linear"
          dataKey="observed"
          name="Observed win rate"
          stroke={SERIES.home}
          strokeWidth={2}
          dot={{ r: 3.5, fill: SERIES.home, stroke: CHART.surface, strokeWidth: 2 }}
          activeDot={{ r: 5, stroke: CHART.surface, strokeWidth: 2 }}
          isAnimationActive={false}
        />
        <Legend
          verticalAlign="top"
          align="right"
          height={26}
          iconType="plainline"
          iconSize={14}
          wrapperStyle={legendStyle}
        />
      </ComposedChart>
    </ResponsiveContainer>
  )
}

const MODEL_SHORT: Record<string, string> = {
  'Logistic Regression': 'Logistic',
  'Random Forest': 'Random Forest',
  XGBoost: 'XGBoost',
  LightGBM: 'LightGBM',
}

export function ModelMetricChart({
  candidates,
  metric,
}: {
  candidates: ModelCandidate[]
  metric: 'accuracy' | 'log_loss' | 'brier' | 'roc_auc'
}) {
  const data = candidates.map((candidate) => ({
    name: MODEL_SHORT[candidate.name] ?? candidate.name,
    validation: candidate.calibrated_validation[metric],
    test: candidate.test[metric],
  }))
  const isPercent = metric === 'accuracy' || metric === 'roc_auc'

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 10, right: 12, left: -18, bottom: 0 }} barGap={2}>
        {grid}
        <XAxis dataKey="name" tick={axisTick} axisLine={axisLine} tickLine={false} interval={0} />
        <YAxis
          tick={axisTick}
          axisLine={false}
          tickLine={false}
          domain={
            metric === 'accuracy'
              ? [0.6, 0.78]
              : metric === 'roc_auc'
                ? [0.68, 0.8]
                : undefined
          }
          ticks={
            metric === 'accuracy'
              ? [0.6, 0.65, 0.7, 0.75]
              : metric === 'roc_auc'
                ? [0.68, 0.72, 0.76, 0.8]
                : undefined
          }
          tickFormatter={(v) => (isPercent ? `${Math.round(Number(v) * 100)}%` : Number(v).toFixed(2))}
        />
        <Tooltip
          cursor={{ fill: 'rgba(255,255,255,0.03)' }}
          content={<ChartTooltip valueFormatter={(value) => (isPercent ? percent(value) : decimal(value, 3))} />}
        />
        <Bar dataKey="validation" name="Validation (2025-26)" fill={SERIES.validation} radius={[3, 3, 0, 0]} barSize={18} isAnimationActive={false} />
        <Bar dataKey="test" name="Test (2026-27)" fill={SERIES.test} radius={[3, 3, 0, 0]} barSize={18} isAnimationActive={false} />
        <Legend verticalAlign="top" align="right" height={26} iconType="circle" iconSize={7} wrapperStyle={legendStyle} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function SeasonAccuracyChart({ seasons }: { seasons: SeasonMetric[] }) {
  const data = seasons.map((season) => ({ ...season, x: season.season_label }))
  const sampleLabel: Record<string, string> = {
    in_sample: 'Training season',
    validation: 'Validation',
    test: 'Held-out test',
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 14, right: 18, left: -14, bottom: 0 }}>
        {grid}
        <XAxis dataKey="x" tick={axisTick} axisLine={axisLine} tickLine={false} interval="preserveStartEnd" />
        <YAxis
          domain={['dataMin - 0.06', 'dataMax + 0.04']}
          tick={axisTick}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${Math.round(Number(v) * 100)}%`}
        />
        <Tooltip
          cursor={{ stroke: CHART.axis, strokeDasharray: '3 3' }}
          content={
            <ChartTooltip
              labelFormatter={(label) => `${label} season`}
              valueFormatter={(value, entry) => {
                const sample = String((entry.payload as { sample?: string })?.sample ?? '')
                return `${percent(value)} · ${sampleLabel[sample] ?? sample}`
              }}
            />
          }
        />
        <Line
          type="monotone"
          dataKey="accuracy"
          name="Accuracy"
          stroke={SERIES.home}
          strokeWidth={2}
          isAnimationActive={false}
          activeDot={{ r: 4.5, fill: SERIES.home, stroke: CHART.surface, strokeWidth: 2 }}
          dot={(props: { cx?: number; cy?: number; payload?: SeasonMetric }) => {
            const { cx, cy, payload } = props
            if (cx === undefined || cy === undefined || !payload) return <g />
            const color =
              payload.sample === 'validation'
                ? SERIES.validation
                : payload.sample === 'test'
                  ? SERIES.test
                  : SERIES.home
            return (
              <circle
                key={`${payload.season}-dot`}
                cx={cx}
                cy={cy}
                r={payload.sample === 'in_sample' ? 2.5 : 4.5}
                fill={color}
                stroke={CHART.surface}
                strokeWidth={2}
              />
            )
          }}
        />
        <Legend
          verticalAlign="top"
          align="right"
          height={26}
          iconType="circle"
          iconSize={7}
          wrapperStyle={legendStyle}
          payload={[
            { value: 'Training seasons', type: 'circle', color: SERIES.home, id: 'train' },
            { value: 'Validation', type: 'circle', color: SERIES.validation, id: 'validation' },
            { value: 'Held-out test', type: 'circle', color: SERIES.test, id: 'test' },
          ]}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}

export function FeatureImportanceChart({ features }: { features: FeatureImportance[] }) {
  const data = [...features]
    .sort((a, b) => b.importance - a.importance)
    .slice(0, 10)
    .reverse()
    .map((feature) => ({ ...feature, pct: feature.importance * 100 }))

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 2, right: 44, left: 0, bottom: 0 }}>
        {grid}
        <XAxis type="number" tick={axisTick} axisLine={axisLine} tickLine={false} tickFormatter={(v) => `${Number(v).toFixed(0)}%`} />
        <YAxis
          type="category"
          dataKey="label"
          width={132}
          tick={{ ...axisTick, fontSize: 9.5 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          cursor={{ fill: 'rgba(255,255,255,0.03)' }}
          content={<ChartTooltip valueFormatter={(value) => `${percent(value / 100, 1)}`} />}
        />
        <Bar dataKey="pct" name="Importance" fill={SERIES.home} radius={[0, 3, 3, 0]} barSize={12} isAnimationActive={false}>
          <LabelList
            dataKey="pct"
            position="right"
            formatter={(value: number) => `${Number(value).toFixed(1)}%`}
            style={{ fill: CHART.text, fontSize: 9 }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function TeamHistoryChart({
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
  const data = history.filter((row) => row.net_rating !== null)

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 10, right: 16, left: -18, bottom: 0 }}>
        {grid}
        <XAxis dataKey="season_label" tick={axisTick} axisLine={axisLine} tickLine={false} interval="preserveStartEnd" />
        <YAxis
          tick={axisTick}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => signed(Number(v), 0)}
          domain={['dataMin - 1.5', 'dataMax + 1.5']}
        />
        <Tooltip
          cursor={{ stroke: CHART.axis, strokeDasharray: '3 3' }}
          content={
            <ChartTooltip
              labelFormatter={(label) => `${label} season`}
              valueFormatter={(value, entry) => {
                const row = entry.payload as { wins?: number; losses?: number } | undefined
                return `${signed(value)} net · ${row?.wins ?? '—'}-${row?.losses ?? '—'}`
              }}
            />
          }
        />
        <ReferenceLine y={0} stroke={CHART.axis} />
        <Line
          type="monotone"
          dataKey="net_rating"
          name="Net rating"
          stroke={SERIES.home}
          strokeWidth={2}
          isAnimationActive={false}
          dot={{ r: 2.5, fill: SERIES.home, stroke: CHART.surface, strokeWidth: 2 }}
          activeDot={{ r: 4.5, fill: SERIES.home, stroke: CHART.surface, strokeWidth: 2 }}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}
