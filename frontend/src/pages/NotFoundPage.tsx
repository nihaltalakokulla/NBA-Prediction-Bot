import { ArrowLeft, Compass } from 'lucide-react'
import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.03] text-fog-500">
        <Compass size={22} />
      </div>
      <div className="kicker mt-5">404 · Off the court</div>
      <h1 className="display-title mt-2 text-[44px] text-fog-100">That play doesn&apos;t exist.</h1>
      <p className="mt-3 max-w-sm text-sm leading-relaxed text-fog-500">
        The page you asked for isn&apos;t in the playbook. Head back to the dashboard or open the
        matchup predictor.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link to="/" className="btn-secondary">
          <ArrowLeft size={14} /> Dashboard
        </Link>
        <Link to="/predict" className="btn-primary h-10 px-5 text-[13px]">
          Predict a matchup
        </Link>
      </div>
    </div>
  )
}
