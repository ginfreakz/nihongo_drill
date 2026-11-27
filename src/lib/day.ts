/** Hour at which a new study day starts (like Anki). Studying at 01:00 still counts for "yesterday". */
export const ROLLOVER_HOUR = 4

function pad(n: number) {
  return String(n).padStart(2, '0')
}

/** Local study-day key "YYYY-MM-DD" for a moment in time. */
export function dayKey(date: Date | number = Date.now(), rolloverHour = ROLLOVER_HOUR): string {
  const d = new Date(typeof date === 'number' ? date : date.getTime())
  d.setHours(d.getHours() - rolloverHour)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Parse a day key into a local Date at noon (noon avoids DST edge cases). */
export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

export function addDays(key: string, days: number): string {
  const d = parseDay(key)
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Whole days from a to b (b - a). */
export function diffDays(a: string, b: string): number {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000)
}

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export function formatDayLong(key: string): string {
  const d = parseDay(key)
  return `${DAY_NAMES[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`
}

export function monthShort(monthIndex: number): string {
  return MONTH_NAMES[monthIndex]
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds))
  const m = Math.floor(s / 60)
  return `${m}:${pad(s % 60)}`
}
