import { ArrowUpDown, ChevronRight, Filter, Search, Shield, SlidersHorizontal } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../services/api'
import { useApi } from '../hooks/useApi'
import type { Team } from '../types'
import { PageHeader } from '../components/PageHeader'
import { TeamBadge } from '../components/TeamBadge'
import { FormDots } from '../components/FormDots'
import { ErrorState, PageSkeleton, EmptyState } from '../components/States'
import { cn, percent, signed } from '../lib/format'

type Conference = 'All' | 'East' | 'West'
type SortKey = 'net_rating' | 'win_pct' | 'points_per_game' | 'def_rating' | 'off_rating'

const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: 'net_rating', label: 'Net rating' },
  { key: 'win_pct', label: 'Win percentage' },
  { key: 'off_rating', label: 'Offensive rating' },
  { key: 'def_rating', label: 'Defensive rating' },
  { key: 'points_per_game', label: 'Points per game' },
]

export function TeamsPage() {
  const { data, error, loading, refetch } = useApi('teams', api.teams)
  const [query, setQuery] = useState('')
  const [conference, setConference] = useState<Conference>('All')
  const [sortKey, setSortKey] = useState<SortKey>('net_rating')

  const teams = useMemo(() => {
    if (!data) return []
    const filtered = data.teams.filter((team) => {
      const matchesConference = conference === 'All' || team.conference === conference
      const haystack = `${team.display_name} ${team.abbreviation} ${team.location}`.toLowerCase()
      return matchesConference && haystack.includes(query.trim().toLowerCase())
    })
    return [...filtered].sort((a, b) => {
      const av = a.stats?.[sortKey]
      const bv = b.stats?.[sortKey]
      if (av === null || av === undefined) return 1
      if (bv === null || bv === undefined) return -1
      // Lower defensive rating is better.
      return sortKey === 'def_rating' ? av - bv : bv - av
    })
  }, [data, conference, query, sortKey])

  const eastCount = data?.teams.filter((team) => team.conference === 'East').length ?? 0
  const westCount = data?.teams.filter((team) => team.conference === 'West').length ?? 0

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow={`${data?.season_label ?? '2026-27'} season · team index`}
        title="Thirty teams, one board."
        description="Records, scoring, efficiency, pace, and recent form for every franchise. Ratings are adjusted for pace and opponent."
        actions={
          <div className="chip">
            <Shield size={12} className="text-accent" /> {data?.teams.length ?? 30} franchises
          </div>
        }
      />

      {loading && !data ? (
        <PageSkeleton rows={2} />
      ) : error && !data ? (
        <ErrorState message={`Could not load teams: ${error}`} onRetry={refetch} />
      ) : (
        <>
          <section className="panel mb-4 overflow-hidden">
            <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative min-w-0 flex-1 sm:max-w-xs">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fog-500" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search the league"
                  className="input h-9 pl-8"
                  aria-label="Search teams"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-lg border border-white/[0.08] bg-ink-900 p-0.5" role="group" aria-label="Conference filter">
                  {(['All', 'East', 'West'] as Conference[]).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setConference(option)}
                      aria-pressed={conference === option}
                      className={cn(
                        'rounded-md px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide transition',
                        conference === option
                          ? 'bg-white/[0.09] text-fog-100'
                          : 'text-fog-500 hover:text-fog-300',
                      )}
                    >
                      {option}
                      <span className="tabular ml-1 text-[9px] text-fog-600">
                        {option === 'All' ? eastCount + westCount : option === 'East' ? eastCount : westCount}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-ink-900 px-2">
                  <ArrowUpDown size={12} className="text-fog-600" />
                  <select
                    value={sortKey}
                    onChange={(event) => setSortKey(event.target.value as SortKey)}
                    className="h-8 bg-transparent pr-1 text-[10px] font-medium text-fog-300 outline-none"
                    aria-label="Sort teams"
                  >
                    {SORTS.map((sort) => (
                      <option key={sort.key} value={sort.key} className="bg-ink-850">
                        {sort.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-white/[0.05] px-3.5 py-2">
              <span className="text-[10px] text-fog-600">
                Showing {teams.length} of {data?.teams.length ?? 30} teams
              </span>
              <span className="hidden items-center gap-1 text-[9px] uppercase tracking-[0.12em] text-fog-600 md:flex">
                <SlidersHorizontal size={10} /> Sorted by {SORTS.find((sort) => sort.key === sortKey)?.label}
              </span>
            </div>
          </section>

          {teams.length === 0 ? (
            <section className="panel">
              <EmptyState
                title="No teams found"
                description="Try a different name, abbreviation, or conference."
                action={
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setQuery('')
                      setConference('All')
                    }}
                  >
                    Clear filters
                  </button>
                }
              />
            </section>
          ) : (
            <>
              <section className="panel hidden overflow-hidden md:block">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[920px] text-left text-[11px]">
                    <thead>
                      <tr className="table-head">
                        <th className="py-3 pl-4 pr-2 font-medium">Team</th>
                        <th className="px-2 py-3 text-right font-medium">W-L</th>
                        <th className="px-2 py-3 text-right font-medium">PCT</th>
                        <th className="px-2 py-3 text-right font-medium">PPG</th>
                        <th className="px-2 py-3 text-right font-medium">OPP</th>
                        <th className="px-2 py-3 text-right font-medium">ORtg</th>
                        <th className="px-2 py-3 text-right font-medium">DRtg</th>
                        <th className="px-2 py-3 text-right font-medium">NET</th>
                        <th className="px-2 py-3 text-right font-medium">PACE</th>
                        <th className="px-2 py-3 text-right font-medium">HOME</th>
                        <th className="px-2 py-3 text-right font-medium">AWAY</th>
                        <th className="px-2 py-3 text-center font-medium">L10</th>
                        <th className="py-3 pl-2 pr-4 text-right font-medium">
                          <span className="sr-only">Open</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {teams.map((team) => (
                        <TeamRow key={team.id} team={team} />
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <div className="grid gap-2.5 sm:grid-cols-2 md:hidden">
                {teams.map((team) => (
                  <Link
                    key={team.id}
                    to={`/teams/${team.id}`}
                    className="panel panel-hover flex items-center gap-3 p-3.5"
                  >
                    <TeamBadge team={team} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-semibold text-fog-100">{team.display_name}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-[10px] text-fog-500">
                        <span className="tabular">{team.stats ? `${team.stats.wins}-${team.stats.losses}` : '—'}</span>
                        <span>·</span>
                        <span>{team.stats ? percent(team.stats.win_pct) : '—'}</span>
                        <span>·</span>
                        <span className={cn('tabular font-medium', (team.stats?.net_rating ?? 0) >= 0 ? 'text-[#6EDC6E]' : 'text-[#F08A8A]')}>
                          {signed(team.stats?.net_rating ?? null)} NET
                        </span>
                      </div>
                      {team.stats && <FormDots results={team.stats.recent_results} className="mt-2" />}
                    </div>
                    <ChevronRight size={14} className="text-fog-600" />
                  </Link>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-fog-600">
                <span className="flex items-center gap-1"><Filter size={10} /> PPG / OPP are season averages</span>
                <span>ORtg, DRtg, NET, and PACE: Basketball Reference</span>
                <span>Home / away / L10 are records</span>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

function TeamRow({ team }: { team: Team }) {
  const stats = team.stats
  return (
    <tr className="table-row group">
      <td className="py-2.5 pl-4 pr-2">
        <Link to={`/teams/${team.id}`} className="flex items-center gap-2.5">
          <TeamBadge team={team} size="sm" ring={false} />
          <span className="min-w-0">
            <span className="block max-w-[160px] truncate text-[12px] font-medium text-fog-200 group-hover:text-fog-100">
              {team.display_name}
            </span>
            <span className="text-[9px] uppercase tracking-wide text-fog-600">
              {team.conference} · #{stats?.conference_rank ?? '—'}
            </span>
          </span>
        </Link>
      </td>
      <td className="px-2 py-2.5 text-right tabular text-fog-200">{stats ? `${stats.wins}-${stats.losses}` : '—'}</td>
      <td className="px-2 py-2.5 text-right tabular text-fog-300">{stats ? percent(stats.win_pct) : '—'}</td>
      <td className="px-2 py-2.5 text-right tabular text-fog-300">{stats ? stats.points_per_game.toFixed(1) : '—'}</td>
      <td className="px-2 py-2.5 text-right tabular text-fog-500">{stats ? stats.opp_points_per_game.toFixed(1) : '—'}</td>
      <td className="px-2 py-2.5 text-right tabular text-fog-300">{stats?.off_rating?.toFixed(1) ?? '—'}</td>
      <td className="px-2 py-2.5 text-right tabular text-fog-300">{stats?.def_rating?.toFixed(1) ?? '—'}</td>
      <td className={cn('px-2 py-2.5 text-right tabular font-semibold', (stats?.net_rating ?? 0) >= 0 ? 'text-[#6EDC6E]' : 'text-[#F08A8A]')}>
        {signed(stats?.net_rating ?? null)}
      </td>
      <td className="px-2 py-2.5 text-right tabular text-fog-500">{stats?.pace?.toFixed(1) ?? '—'}</td>
      <td className="px-2 py-2.5 text-right tabular text-fog-500">{stats?.home_record ?? '—'}</td>
      <td className="px-2 py-2.5 text-right tabular text-fog-500">{stats?.away_record ?? '—'}</td>
      <td className="px-2 py-2.5">
        <div className="flex flex-col items-center gap-1">
          <span className="tabular text-[10px] text-fog-400">{stats?.last10_record ?? '—'}</span>
          {stats && <FormDots results={stats.recent_results} />}
        </div>
      </td>
      <td className="py-2.5 pl-2 pr-4 text-right">
        <Link
          to={`/teams/${team.id}`}
          aria-label={`Open ${team.display_name}`}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-fog-600 transition hover:bg-white/[0.06] hover:text-fog-200"
        >
          <ChevronRight size={14} />
        </Link>
      </td>
    </tr>
  )
}
