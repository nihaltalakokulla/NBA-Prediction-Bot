import { Check, ChevronDown, Search } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Team } from '../types'
import { cn } from '../lib/format'
import { TeamBadge } from './TeamBadge'

interface TeamSelectProps {
  teams: Team[]
  value: number | null
  onChange: (teamId: number) => void
  label: string
  tone: 'home' | 'away'
  disabledTeamId?: number | null
  placeholder?: string
}

export function TeamSelect({
  teams,
  value,
  onChange,
  label,
  tone,
  disabledTeamId,
  placeholder = 'Select a team',
}: TeamSelectProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listboxId = useId()
  const selected = teams.find((team) => team.id === value)

  useEffect(() => {
    function handlePointer(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [])

  useEffect(() => {
    if (open) {
      setSearch('')
      window.setTimeout(() => inputRef.current?.focus(), 30)
    }
  }, [open])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return teams
    return teams.filter((team) =>
      `${team.display_name} ${team.abbreviation} ${team.conference}`.toLowerCase().includes(query),
    )
  }, [search, teams])

  const accent = tone === 'home' ? 'text-series-blue' : 'text-series-away'
  const accentBg = tone === 'home' ? 'bg-series-blue' : 'bg-series-away'

  return (
    <div ref={rootRef} className="relative">
      <div className="mb-2 flex items-center justify-between">
        <span className="kicker">{label}</span>
        <span className={cn('text-[10px] font-semibold uppercase tracking-[0.16em]', accent)}>
          {tone === 'home' ? 'Home' : 'Away'}
        </span>
      </div>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={selected ? `${label}: ${selected.display_name}, change team` : `${label}: ${placeholder}`}
        className={cn(
          'group flex w-full items-center gap-3 rounded-xl border bg-ink-900/70 p-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
          open ? 'border-white/20' : 'border-white/[0.09] hover:border-white/[0.17]',
        )}
      >
        {selected ? (
          <>
            <TeamBadge team={selected} size="lg" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-fog-100">
                {selected.display_name}
              </span>
              <span className="mt-0.5 block text-[11px] text-fog-500">
                {selected.stats
                  ? `${selected.stats.wins}-${selected.stats.losses} · ${selected.conference} · ${selected.stats.streak}`
                  : `${selected.conference} Conference`}
              </span>
            </span>
          </>
        ) : (
          <>
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl border border-dashed border-white/15 text-fog-600">
              <span className="font-display text-lg">?</span>
            </span>
            <span className="text-sm text-fog-500">{placeholder}</span>
          </>
        )}
        <ChevronDown
          size={17}
          className={cn('ml-auto shrink-0 text-fog-500 transition', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-2 overflow-hidden rounded-xl border border-white/15 bg-ink-850 p-1.5 shadow-[0_24px_70px_-16px_rgba(0,0,0,0.9)]">
          <div className="relative px-1 pb-1.5 pt-0.5">
            <Search size={14} className="absolute left-3.5 top-1/2 mt-[-3px] -translate-y-1/2 text-fog-500" />
            <input
              ref={inputRef}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search all 30 teams"
              className="h-9 w-full rounded-lg border border-white/[0.08] bg-ink-900 pl-8 pr-3 text-sm text-fog-100 outline-none placeholder:text-fog-600 focus:border-accent/40"
              aria-label={`Search teams for ${label.toLowerCase()}`}
            />
          </div>
          <div
            id={listboxId}
            role="listbox"
            aria-label={label}
            className="max-h-[302px] overflow-y-auto pr-0.5"
          >
            {filtered.length === 0 && (
              <div className="px-3 py-6 text-center text-xs text-fog-500">No teams match “{search}”.</div>
            )}
            {filtered.map((team) => {
              const disabled = team.id === disabledTeamId
              const isSelected = team.id === value
              return (
                <button
                  key={team.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={disabled}
                  onClick={() => {
                    if (disabled) return
                    onChange(team.id)
                    setOpen(false)
                  }}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition',
                    disabled && 'cursor-not-allowed opacity-35',
                    isSelected ? 'bg-white/[0.07]' : 'hover:bg-white/[0.045]',
                  )}
                >
                  <TeamBadge team={team} size="sm" ring={false} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-fog-200">
                      {team.display_name}
                    </span>
                    <span className="text-[10px] text-fog-600">
                      {team.abbreviation} · {team.stats ? `${team.stats.wins}-${team.stats.losses}` : team.conference}
                    </span>
                  </span>
                  {isSelected && <Check size={15} className={accent} />}
                  {disabled && !isSelected && (
                    <span className="text-[9px] uppercase tracking-wide text-fog-600">Selected</span>
                  )}
                </button>
              )
            })}
          </div>
          <div className="mt-1 flex items-center gap-2 border-t border-white/[0.06] px-2 py-2">
            <span className={cn('h-1.5 w-1.5 rounded-full', accentBg)} />
            <span className="text-[10px] text-fog-600">
              {filtered.length} team{filtered.length === 1 ? '' : 's'} available
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
