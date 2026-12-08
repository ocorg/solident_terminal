'use client'

// Small UI kit (copied and simplified from apps/web/src/components/ui).
// Hierarchy: primary = the one action of the screen · secondary · quiet = cancel/back · danger.

export function Spinner() {
  return <span aria-hidden className="inline-block size-4 animate-spin rounded-full border-2 border-current border-e-transparent" />
}

const variants = {
  primary: 'bg-navy-700 text-white shadow-sm hover:bg-navy-900 disabled:bg-navy-700/50',
  cta: 'bg-gold-500 text-navy-900 shadow-sm hover:brightness-95',
  secondary: 'border border-navy-100 bg-white text-navy-700 hover:border-navy-700/40 hover:bg-navy-100/50',
  quiet: 'text-ink-600 hover:bg-navy-100/60 hover:text-navy-900',
  danger: 'bg-danger text-white shadow-sm hover:brightness-90',
  dangerQuiet: 'text-danger hover:bg-danger/10',
} as const
export type BtnVariant = keyof typeof variants

export function Btn({
  variant = 'secondary',
  size = 'md',
  busy = false,
  className = '',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg' | 'xl'; busy?: boolean }) {
  const sz = size === 'xl' ? 'min-h-16 px-6 text-lg' : size === 'lg' ? 'min-h-12 px-5 text-base' : size === 'sm' ? 'min-h-9 px-3 text-sm' : 'min-h-11 px-4 text-sm'
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || busy}
      className={`inline-flex items-center justify-center gap-2 rounded-[10px] font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${sz} ${variants[variant]} ${className}`}
    >
      {busy && <Spinner />}
      {children}
    </button>
  )
}

export function Label({ htmlFor, children, hint }: { htmlFor?: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="mb-1">
      <label htmlFor={htmlFor} className="block text-sm font-bold text-navy-900">
        {children}
      </label>
      {hint && <p className="text-xs text-ink-600">{hint}</p>}
    </div>
  )
}
