import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { KANA_GROUPS } from '../../data/kana'
import { loadKanji, type KanjiEntry } from '../../data/kanji'
import { db, type DailyLog } from '../../db/schema'
import { useAllDaily, useKanaStats, useSettings, useToday } from '../../hooks'
import { addDays, dayKey, parseDay } from '../../lib/day'
import { groupMastery } from '../../lib/kanaProgress'
import { currentStreak, isActiveDay, longestStreak } from '../../lib/streak'
import { memoryStatus, Rating, State } from '../../srs/scheduler'
import { KANJI_DECK } from '../../srs/kanji'
import { VOCAB_DECK } from '../../srs/vocab'
import { Card, cx } from '../../components/ui'
import { Heatmap } from '../today/Heatmap'
import { BarChart, type BarDatum } from './BarChart'

const DAY_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

function fullDay(key: string) {
  const d = parseDay(key)
  return `${DAY_SHORT[d.getDay()]}, ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`
}

function Tile({ value, label, sub }: { value: string | number; label: string; sub?: string }) {
  return (
    <Card className="text-center">
      <div className="text-3xl font-bold tabular-nums">{value}</div>
      <div className="text-sm text-stone-600 dark:text-stone-300">{label}</div>
      {sub && <div className="mt-0.5 text-xs text-stone-500">{sub}</div>}
    </Card>
  )
}

export function StatsPage() {
  const settings = useSettings()
  const today = useToday()
  const daily = useAllDaily()
  const kanaStats = useKanaStats()
  const logs = useLiveQuery(() => db.reviewLogs.where('ts').above(Date.now() - 31 * 86_400_000).toArray(), [])
  const totalReviews = useLiveQuery(() => db.reviewLogs.count(), [])
  const cards = useLiveQuery(() => db.cards.toArray(), [])
  const [kanji, setKanji] = useState<KanjiEntry[] | null>(null)

  useEffect(() => {
    void loadKanji().then(setKanji)
  }, [])

  if (!settings || !daily || !kanaStats || !logs || totalReviews === undefined || !cards || !kanji) return null

  // ── Tiles ──
  const activeDays = [...daily.values()].filter(isActiveDay).length
  const kanaMinutes = Math.round([...daily.values()].reduce((a, l) => a + l.kanaSeconds, 0) / 60)
  const passed = logs.filter((l) => l.rating > Rating.Again).length
  const retention = logs.length ? Math.round((passed / logs.length) * 100) : null
  const byItem = (deck: string) => {
    const m = new Map<string, typeof cards>()
    for (const c of cards) if (c.deck === deck) m.set(c.itemId, [...(m.get(c.itemId) ?? []), c])
    return m
  }
  const knownCount = (deck: string) =>
    [...byItem(deck).values()].filter((cs) => {
      const s = memoryStatus(cs)
      return s === 'known' || s === 'mature'
    }).length

  // ── Reviews per day (last 30 days) ──
  const perDay = new Map<string, number>()
  for (const l of logs) perDay.set(dayKey(l.ts), (perDay.get(dayKey(l.ts)) ?? 0) + 1)
  const last30: BarDatum[] = Array.from({ length: 30 }, (_, i) => {
    const key = addDays(today, i - 29)
    return { label: String(parseDay(key).getDate()), full: fullDay(key), value: perDay.get(key) ?? 0, highlight: key === today }
  })

  // ── Forecast (next 14 days; today includes overdue) ──
  const forecastMap = new Map<string, number>()
  for (const c of cards) {
    if (c.state === State.New || c.suspended) continue
    const key = c.due <= Date.now() ? today : dayKey(c.due)
    forecastMap.set(key, (forecastMap.get(key) ?? 0) + 1)
  }
  const forecast: BarDatum[] = Array.from({ length: 14 }, (_, i) => {
    const key = addDays(today, i)
    return { label: i === 0 ? 'hari ini' : String(parseDay(key).getDate()), full: fullDay(key), value: forecastMap.get(key) ?? 0, highlight: i === 0 }
  })

  const heatLevel = (l: DailyLog | undefined) => {
    if (!isActiveDay(l)) return 0
    const minutes = l!.kanaSeconds / 60 + l!.immersionMinutes + l!.reviews / 4
    return minutes >= 30 ? 3 : minutes >= 10 ? 2 : 1
  }

  return (
    <div className="space-y-4 pt-2">
      <h1 className="text-2xl font-bold">Statistik</h1>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tile value={`${currentStreak(daily, today)} 🔥`} label="hari beruntun" sub={`terpanjang ${longestStreak(daily)} hari`} />
        <Tile value={activeDays} label="hari belajar" sub={`${kanaMinutes} menit latihan kana`} />
        <Tile value={totalReviews} label="total review" sub={retention === null ? 'belum ada review' : `${retention}% ingat (30 hari)`} />
        <Tile value={knownCount(VOCAB_DECK)} label="kata dikenal" sub={`${byItem(VOCAB_DECK).size} kata di deck`} />
        <Tile value={knownCount(KANJI_DECK)} label="kanji dikenal" sub={`dari ${kanji.length} kanji N5–N3`} />
        <Tile value={`${settings.kanaUnlocked}/${KANA_GROUPS.length}`} label="grup kana terbuka" />
      </div>

      <Card className="grid gap-6 md:grid-cols-2">
        <BarChart title="Review per hari (30 hari terakhir)" data={last30} unit="review" />
        <BarChart title="Perkiraan review (14 hari ke depan)" data={forecast} unit="kartu" />
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Riwayat belajar (setahun)</h2>
        <Heatmap logs={daily} today={today} weeks={52} levelOf={heatLevel} />
      </Card>

      <Card>
        <h2 className="mb-1 font-semibold">Kecepatan kana</h2>
        <p className="mb-3 text-xs text-stone-500">Dari 10 jawaban terakhir per huruf. Target: akurasi ≥ 95% dan secepat target per grup.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs text-stone-500 dark:border-stone-800">
                <th className="py-1.5 pr-3 font-medium">Grup</th>
                <th className="py-1.5 pr-3 text-right font-medium">Akurasi</th>
                <th className="py-1.5 pr-3 text-right font-medium">Rata-rata</th>
                <th className="py-1.5 text-right font-medium">Target</th>
              </tr>
            </thead>
            <tbody>
              {KANA_GROUPS.slice(0, settings.kanaUnlocked).map((g) => {
                const m = groupMastery(g, kanaStats)
                return (
                  <tr key={g.id} className="border-b border-stone-100 last:border-0 dark:border-stone-800">
                    <td className="font-jp py-1.5 pr-3">{g.label}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{m.minAttempts || m.accuracy ? `${Math.round(m.accuracy * 100)}%` : '–'}</td>
                    <td className={cx('py-1.5 pr-3 text-right tabular-nums', m.avgMs > 0 && m.avgMs <= g.targetMs && 'text-emerald-700 dark:text-emerald-400')}>
                      {m.avgMs ? `${(m.avgMs / 1000).toFixed(1).replace('.', ',')} dtk` : '–'}
                    </td>
                    <td className="py-1.5 text-right text-stone-500 tabular-nums">{(g.targetMs / 1000).toFixed(1).replace('.', ',')} dtk</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
