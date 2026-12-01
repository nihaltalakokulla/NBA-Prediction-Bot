import {
  Activity,
  ChevronRight,
  History,
  LayoutDashboard,
  Shield,
  Swords,
} from 'lucide-react'
import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Wordmark } from './LogoMark'
import { api } from '../services/api'
import { useApi } from '../hooks/useApi'
import { cn } from '../lib/format'

const NAV = [
  { to: '/', label: 'Dashboard', short: 'Home', icon: LayoutDashboard, end: true },
  { to: '/predict', label: 'Matchup Predictor', short: 'Predict', icon: Swords },
  { to: '/teams', label: 'Teams', short: 'Teams', icon: Shield },
  { to: '/model', label: 'Model Performance', short: 'Model', icon: Activity },
  { to: '/history', label: 'Prediction History', short: 'History', icon: History },
]

export function Layout() {
  const health = useApi('health', api.health)
  const online = health.data?.model_ready === true
  const location = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [location.pathname])

  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink-950"
      >
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[250px] flex-col border-r border-white/[0.06] bg-ink-950/70 backdrop-blur-xl lg:flex">
        <div className="px-6 pb-6 pt-7">
          <NavLink to="/" aria-label="Courtside Lab dashboard">
            <Wordmark />
          </NavLink>
        </div>

        <div className="px-4">
          <div className="kicker mb-2 px-2.5">Workspace</div>
          <nav className="space-y-1" aria-label="Primary">
            {NAV.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-[13px] transition',
                      isActive
                        ? 'bg-white/[0.065] font-medium text-fog-100'
                        : 'text-fog-400 hover:bg-white/[0.035] hover:text-fog-200',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={cn(
                          'grid h-8 w-8 place-items-center rounded-lg border transition',
                          isActive
                            ? 'border-accent/25 bg-accent/10 text-accent'
                            : 'border-white/[0.06] bg-white/[0.02] text-fog-500 group-hover:text-fog-300',
                        )}
                      >
                        <Icon size={15} strokeWidth={2} />
                      </span>
                      <span className="flex-1">{item.label}</span>
                      {isActive && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
                    </>
                  )}
                </NavLink>
              )
            })}
          </nav>
        </div>

        <div className="mt-auto space-y-3 p-4">
          <div className="rounded-xl border border-white/[0.06] bg-ink-900/70 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-fog-500">
                Inference
              </span>
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  online ? 'bg-good shadow-[0_0_8px_rgba(12,163,12,0.7)]' : 'bg-warning',
                )}
              />
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-[12px] font-medium text-fog-200">
              {health.loading ? 'Connecting to API' : online ? 'Model online' : 'API unreachable'}
              {online && <ChevronRight size={12} className="text-fog-600" />}
            </div>
            <div className="mt-1 truncate text-[10px] text-fog-600">
              {health.data?.version ? `Build ${health.data.version.slice(-8)}` : 'Local FastAPI service'}
            </div>
          </div>

          <p className="px-1 text-[10px] leading-relaxed text-fog-600">
            Analytics and paper predictions only. No wagering, deposits, or real-money features.
          </p>
        </div>
      </aside>

      <div className="lg:pl-[250px]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/[0.06] bg-ink-950/80 px-4 backdrop-blur-xl sm:px-6 lg:hidden">
          <NavLink to="/" aria-label="Courtside Lab dashboard">
            <Wordmark compact />
          </NavLink>
          <div className="flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5">
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                online ? 'bg-good' : health.loading ? 'bg-warning' : 'bg-critical',
              )}
            />
            <span className="text-[10px] font-medium text-fog-400">
              {online ? 'Model online' : health.loading ? 'Checking' : 'Offline'}
            </span>
          </div>
        </header>

        <main id="main" className="mx-auto min-h-[calc(100vh-64px)] w-full max-w-[1500px] px-4 pb-24 pt-6 sm:px-6 sm:pt-8 lg:px-8 lg:pb-10 lg:pt-9">
          <Outlet />
        </main>

        <footer className="mx-auto hidden w-full max-w-[1500px] items-center justify-between gap-4 border-t border-white/[0.05] px-8 py-5 text-[10px] text-fog-600 lg:flex">
          <span>Courtside Lab · NBA prediction intelligence · 2026-27 season</span>
          <span>Data: ESPN public API &amp; Basketball Reference · For analysis only</span>
        </footer>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-ink-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
        aria-label="Primary"
      >
        <div className="grid grid-cols-5">
          {NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex h-[60px] flex-col items-center justify-center gap-1 text-[9px] font-medium transition',
                    isActive ? 'text-accent' : 'text-fog-500',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        'grid h-7 w-10 place-items-center rounded-lg transition',
                        isActive && 'bg-accent/10',
                      )}
                    >
                      <Icon size={17} strokeWidth={2} />
                    </span>
                    {item.short}
                  </>
                )}
              </NavLink>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
