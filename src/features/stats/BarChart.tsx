import { useState } from 'react'
import { cx } from '../../components/ui'

export interface BarDatum {
  /** Short x-axis label (e.g. "27") */
  label: string
  /** Full label for the tooltip / table (e.g. "Jumat, 27 Nov") */
  full: string
  value: number
  highlight?: boolean
}

/**
 * Single-series bar chart (one hue, so no legend): thin bars with rounded tops anchored to the
 * baseline, 2px gaps, a recessive max gridline, a hover tooltip per bar, and a table view.
 */
export function BarChart({ data, unit, title }: { data: BarDatum[]; unit: string; title: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const max = Math.max(1, ...data.map((d) => d.value))
  const tickIdx = new Set([0, Math.floor((data.length - 1) / 2), data.length - 1])

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <button type="button" onClick={() => setTable((t) => !t)} className="text-xs text-stone-500 underline-offset-2 hover:underline">
          {table ? 'Lihat grafik' : 'Lihat tabel'}
        </button>
      </div>
      {table ? (
        <div className="max-h-56 overflow-auto rounded-lg border border-stone-200 dark:border-stone-800">
          <table className="w-full text-sm">
            <tbody>
              {data.map((d) => (
                <tr key={d.full} className="border-b border-stone-100 last:border-0 dark:border-stone-800">
                  <td className="px-3 py-1 text-stone-500">{d.full}</td>
                  <td className="px-3 py-1 text-right tabular-nums">
                    {d.value} {unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div role="img" aria-label={`${title}: maksimum ${max} ${unit}`}>
          <div className="relative h-36">
            {/* recessive max gridline */}
            <div className="absolute inset-x-0 top-0 border-t border-dashed border-stone-200 dark:border-stone-800" />
            <span className="absolute -top-2 left-0 bg-white pr-1 text-[10px] text-stone-400 tabular-nums dark:bg-stone-900">{max}</span>
            <div className="absolute inset-0 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
              {data.map((d, i) => (
                <div
                  key={d.full}
                  className="relative flex h-full flex-1 items-end"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  tabIndex={0}
                  aria-label={`${d.full}: ${d.value} ${unit}`}
                >
                  <div
                    className={cx(
                      'w-full rounded-t-[4px] transition-colors',
                      d.value === 0 ? 'bg-transparent' : hover === i ? 'bg-shu-700' : d.highlight ? 'bg-shu-600' : 'bg-shu-500/80',
                    )}
                    style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value > 0 ? 2 : 0 }}
                  />
                  {hover === i && (
                    <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 rounded-md bg-stone-900 px-2 py-1 text-[11px] whitespace-nowrap text-white shadow dark:bg-stone-100 dark:text-stone-900">
                      {d.full}: <b className="tabular-nums">{d.value}</b> {unit}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-1 flex gap-[2px] border-t border-stone-300 pt-1 dark:border-stone-700">
            {data.map((d, i) => (
              <span key={d.full} className="flex-1 text-center text-[10px] whitespace-nowrap text-stone-500">
                {tickIdx.has(i) ? d.label : ''}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
