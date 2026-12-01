interface LogoMarkProps {
  size?: number
  className?: string
}

export function LogoMark({ size = 38, className = '' }: LogoMarkProps) {
  return (
    <div
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-[10px] bg-accent ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="h-full w-full">
        <path d="M0 31h40" stroke="#07090E" strokeWidth="1.2" opacity="0.55" />
        <path d="M20 4v32" stroke="#07090E" strokeWidth="1.2" opacity="0.4" />
        <circle cx="20" cy="20" r="8.5" fill="none" stroke="#07090E" strokeWidth="1.4" />
        <circle cx="20" cy="20" r="2.2" fill="#07090E" />
        <path d="M4.5 4.5v9M35.5 26v9" stroke="#07090E" strokeWidth="1.5" opacity="0.6" />
      </svg>
    </div>
  )
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <LogoMark size={compact ? 32 : 38} />
      <div className="min-w-0">
        <div className="font-display text-[20px] font-semibold uppercase leading-none tracking-[0.055em] text-fog-100">
          Courtside
          <span className="ml-1 text-accent">Lab</span>
        </div>
        {!compact && (
          <div className="mt-1 text-[8.5px] font-semibold uppercase tracking-[0.26em] text-fog-500">
            Basketball intelligence
          </div>
        )}
      </div>
    </div>
  )
}
