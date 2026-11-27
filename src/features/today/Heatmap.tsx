import type { DailyLog } from '../../db/schema'
import { addDays, monthShort, parseDay } from '../../lib/day'
import { cx } from '../../components/ui'

const LEVEL_CLASS = [
  'bg-stone-200 dark:bg-stone-800',
  'bg-shu-100 dark:bg-shu-700/40',
  'bg-shu-500/70',
  'bg-shu-600',
]

/**
 * GitHub-style activity grid. `levelOf` maps a day's log to 0..3.
 * Columns are weeks (Monday first), the last column contains today.
 */
export function Heatmap({
  logs,
  today,
  weeks = 18,
  levelOf,
}: {
  logs: Map<string, DailyLog>
  today: string
  weeks?: number
  levelOf: (log: DailyLog | undefined) => number
}) {
  const todayDate = parseDay(today)
  const weekday = (todayDate.getDay() + 6) % 7 // 0 = Monday
  const start = addDays(today, -(weeks - 1) * 7 - weekday)

  const columns: { day: string; future: boolean }[][] = []
  for (let w = 0; w < weeks; w++) {
    const col = []
    for (let d = 0; d < 7; d++) {
      const day = addDays(start, w * 7 + d)
      col.push({ day, future: day > today })
    }
    columns.push(col)
  }

  return (
    <div>
      <div className="flex gap-[3px] overflow-x-auto pb-1">
        {columns.map((col, i) => {
          const first = parseDay(col[0].day)
          const showMonth = i === 0 || first.getDate() <= 7
          return (
            <div key={col[0].day} className="flex flex-col gap-[3px]">
              <div className="h-3 text-[9px] leading-3 text-stone-500">{showMonth ? monthShort(first.getMonth()) : ''}</div>
              {col.map(({ day, future }) => {
                const log = logs.get(day)
                const level = future ? -1 : levelOf(log)
                return (
                  <div
                    key={day}
                    title={future ? undefined : `${day}${log ? ` · kana ${Math.round(log.kanaSeconds / 60)} mnt` : ''}`}
                    className={cx(
                      'size-3 rounded-[3px]',
                      level < 0 ? 'bg-transparent' : LEVEL_CLASS[level],
                      day === today && 'ring-1 ring-stone-500',
                    )}
                  />
                )
              })}
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-[10px] text-stone-500">
        Sedikit
        {LEVEL_CLASS.map((c) => (
          <span key={c} className={cx('size-2.5 rounded-[2px]', c)} />
        ))}
        Lengkap
      </div>
    </div>
  )
}
