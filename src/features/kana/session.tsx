import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { addToDaily, updateSettings } from '../../db/repo'
import type { DrillModeKey } from '../../db/schema'
import { useSettings } from '../../hooks'
import { dayKey, formatDuration } from '../../lib/day'
import { Button, Card, cx } from '../../components/ui'

/** Seconds of inactivity after which time stops counting toward the daily goal. */
const IDLE_CAP_SEC = 20

/**
 * Session timer that only counts active time (pauses when idle or the tab is hidden)
 * and writes it to the daily log every few seconds, so leaving mid-session still counts.
 */
export function useSessionClock(durationSec: number, { countKanaTime = true } = {}) {
  const [elapsed, setElapsed] = useState(0)
  const [finished, setFinished] = useState(false)
  const lastActivity = useRef(0)
  const pending = useRef(0)

  useEffect(() => {
    lastActivity.current = performance.now()
  }, [])

  useEffect(() => {
    if (finished) return
    const id = window.setInterval(() => {
      const idle = (performance.now() - lastActivity.current) / 1000
      if (document.visibilityState !== 'visible' || idle > IDLE_CAP_SEC) return
      pending.current += 1
      setElapsed((e) => {
        const next = e + 1
        if (durationSec > 0 && next >= durationSec) setFinished(true)
        return next
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [finished, durationSec])

  const flush = useCallback(() => {
    const s = pending.current
    if (s > 0) {
      pending.current = 0
      if (countKanaTime) void addToDaily({ kanaSeconds: s }, dayKey())
    }
  }, [countKanaTime])

  useEffect(() => {
    const id = window.setInterval(flush, 5000)
    return () => {
      window.clearInterval(id)
      flush()
    }
  }, [flush])

  useEffect(() => {
    if (finished) flush()
  }, [finished, flush])

  const markActivity = useCallback(() => {
    lastActivity.current = performance.now()
  }, [])

  return { elapsed, finished, finish: () => setFinished(true), markActivity }
}

const COMBO_MILESTONES = [10, 25, 50, 100, 200]

export function useCombo() {
  const [combo, setCombo] = useState(0)
  const [best, setBest] = useState(0)
  const [milestone, setMilestone] = useState<number | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const hit = useCallback((ok: boolean) => {
    setCombo((c) => {
      const next = ok ? c + 1 : 0
      setBest((b) => Math.max(b, next))
      if (COMBO_MILESTONES.includes(next)) {
        setMilestone(next)
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => setMilestone(null), 1600)
      }
      return next
    })
  }, [])

  useEffect(() => () => window.clearTimeout(timer.current), [])
  return { combo, best, milestone, hit }
}

export function SessionHeader({
  onEnd,
  correct,
  wrong,
  elapsed,
  durationSec,
  combo,
  milestone,
  banner,
}: {
  onEnd: () => void
  correct: number
  wrong: number
  elapsed: number
  durationSec: number
  combo: number
  milestone: number | null
  banner?: ReactNode
}) {
  const settings = useSettings()
  // Rate is meaningless in the first seconds; show it once there is enough data.
  const perMinute = elapsed >= 20 ? String(Math.round((correct / elapsed) * 60)) : '–'

  return (
    <>
      <div className="flex items-center justify-between gap-3 text-sm">
        <Button variant="ghost" onClick={onEnd} className="px-2">
          ✕ Selesai
        </Button>
        <div className="flex items-center gap-3 tabular-nums text-stone-500">
          <span title="Benar">✓ {correct}</span>
          <span title="Salah">✗ {wrong}</span>
          <span title="Benar per menit">{perMinute}/mnt</span>
          <span
            title="Combo (benar berturut-turut)"
            className={cx('min-w-12 font-semibold transition-colors', combo >= 5 ? 'text-shu-600' : 'text-stone-400')}
          >
            🔥{combo}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => settings && updateSettings({ autoSpeak: !settings.autoSpeak })}
            title={settings?.autoSpeak ? 'Suara otomatis: nyala (klik untuk senyap)' : 'Mode senyap (klik untuk menyalakan suara)'}
            className="rounded-lg px-1.5 py-1 text-base hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            {settings?.autoSpeak ? '🔊' : '🔇'}
          </button>
          <span className="font-semibold tabular-nums">
            {durationSec > 0 ? formatDuration(Math.max(0, durationSec - elapsed)) : formatDuration(elapsed)}
          </span>
        </div>
      </div>
      {durationSec > 0 && (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
          <div className="h-full bg-shu-500 transition-all" style={{ width: `${Math.min(100, (elapsed / durationSec) * 100)}%` }} />
        </div>
      )}
      <div className="relative">
        {milestone && (
          <div className="animate-pop pointer-events-none absolute inset-x-0 top-3 z-10 text-center text-2xl font-black text-shu-600 drop-shadow">
            COMBO {milestone}! 🔥
          </div>
        )}
      </div>
      {banner}
    </>
  )
}

export interface SummaryItem {
  label: string
  sub: string
}

export function Summary({
  mode,
  correct,
  total,
  avgMs,
  elapsed,
  bestCombo,
  banner,
  tricky,
  trickyTitle = 'Paling menantang',
  onAgain,
}: {
  mode: DrillModeKey
  correct: number
  total: number
  avgMs: number
  elapsed: number
  bestCombo: number
  banner?: ReactNode
  tricky: SummaryItem[]
  trickyTitle?: string
  onAgain: () => void
}) {
  const settings = useSettings()
  const [record, setRecord] = useState<{ isNew: boolean; previous?: number; rate: number } | null>(null)
  const checked = useRef(false)
  const rate = elapsed > 0 ? Math.round((correct / elapsed) * 60) : 0

  useEffect(() => {
    if (!settings || checked.current) return
    checked.current = true
    const previous = settings.records?.[mode]
    // Only sessions of at least a minute count, so short bursts don't set unbeatable records.
    if (elapsed >= 60 && rate > (previous ?? 0)) {
      void updateSettings({ records: { ...settings.records, [mode]: rate } })
      setRecord({ isNew: true, previous, rate })
    } else {
      setRecord({ isNew: false, previous, rate })
    }
  }, [settings, mode, elapsed, rate])

  const accuracy = total ? correct / total : 0

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-4 py-8">
      <h1 className="text-center text-2xl font-bold">Sesi selesai 👏</h1>
      {banner}
      {record?.isNew && (
        <p className="animate-pop rounded-xl bg-amber-100 px-3 py-2 text-center font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
          🏆 Rekor baru: {record.rate} benar/menit
          {record.previous ? ` (sebelumnya ${record.previous})` : ''}
        </p>
      )}
      <Card>
        <div className="grid grid-cols-4 gap-2 text-center">
          <div>
            <div className="text-xl font-bold tabular-nums">{formatDuration(elapsed)}</div>
            <div className="text-xs text-stone-500">waktu aktif</div>
          </div>
          <div>
            <div className="text-xl font-bold tabular-nums">{Math.round(accuracy * 100)}%</div>
            <div className="text-xs text-stone-500">akurasi ({total})</div>
          </div>
          <div>
            <div className="text-xl font-bold tabular-nums">{avgMs ? (avgMs / 1000).toFixed(1).replace('.', ',') : '–'}</div>
            <div className="text-xs text-stone-500">dtk / soal</div>
          </div>
          <div>
            <div className="text-xl font-bold tabular-nums">🔥{bestCombo}</div>
            <div className="text-xs text-stone-500">combo terbaik</div>
          </div>
        </div>
        {record && !record.isNew && record.previous !== undefined && (
          <p className="mt-3 text-center text-xs text-stone-500">
            {rate} benar/menit · rekor kamu {record.previous}/menit{elapsed < 60 ? ' (sesi < 1 menit tidak dihitung)' : ''}
          </p>
        )}
      </Card>
      {tricky.length > 0 && (
        <Card>
          <h2 className="mb-2 text-sm font-semibold">{trickyTitle}</h2>
          <div className="flex flex-wrap gap-2">
            {tricky.map((t) => (
              <div key={t.label} className="rounded-lg border border-stone-200 px-3 py-1.5 text-center dark:border-stone-700">
                <div className="font-jp text-xl">{t.label}</div>
                <div className="text-[11px] text-stone-500">{t.sub}</div>
              </div>
            ))}
          </div>
        </Card>
      )}
      <div className="flex gap-2">
        <Link to="/" className="flex-1">
          <Button variant="secondary" className="w-full">
            Ke Hari Ini
          </Button>
        </Link>
        <Button className="flex-1" onClick={onAgain} autoFocus>
          Latihan lagi
        </Button>
      </div>
      <p className="text-center text-xs text-stone-400">Tekan Enter untuk latihan lagi</p>
    </div>
  )
}

export function UnlockBanner({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div className="mt-3 rounded-xl bg-emerald-100 px-3 py-2 text-center text-sm font-semibold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
      🎉 <span className="font-jp">{message}</span>
    </div>
  )
}
