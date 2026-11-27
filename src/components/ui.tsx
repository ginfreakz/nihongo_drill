import type { ButtonHTMLAttributes, ReactNode } from 'react'

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ')
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  // Tailwind can't tell which of two conflicting bg-/border- classes wins, so defaults apply only when not overridden.
  const customBg = /(^|\s)bg-/.test(className ?? '')
  const customBorder = /(^|\s)border-(?!dashed)[a-z]+-\d/.test(className ?? '')
  return (
    <section
      className={cx(
        'rounded-2xl border p-4 shadow-sm',
        !customBg && 'bg-white dark:bg-stone-900',
        !customBorder && 'border-stone-200 dark:border-stone-800',
        className,
      )}
    >
      {children}
    </section>
  )
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-shu-600 text-white hover:bg-shu-700 disabled:bg-stone-300 dark:disabled:bg-stone-700',
  secondary:
    'border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800',
  ghost: 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800',
  danger: 'bg-red-700 text-white hover:bg-red-800',
}

export function Button({
  variant = 'primary',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed',
        VARIANTS[variant],
        className,
      )}
      {...props}
    />
  )
}

export function ProgressBar({ value, max, className }: { value: number; max: number; className?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className={cx('h-2 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800', className)}>
      <div
        className={cx('h-full rounded-full transition-all', pct >= 100 ? 'bg-emerald-500' : 'bg-shu-500')}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

export function CheckCircle({ done }: { done: boolean }) {
  return (
    <span
      aria-hidden
      className={cx(
        'flex size-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold',
        done
          ? 'border-emerald-500 bg-emerald-500 text-white'
          : 'border-stone-300 text-transparent dark:border-stone-600',
      )}
    >
      ✓
    </span>
  )
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: string; disabled?: boolean }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={cx(
            'rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-40',
            o.value === value
              ? 'border-shu-600 bg-shu-50 text-shu-700 dark:bg-shu-700/20 dark:text-shu-100'
              : 'border-stone-300 text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
