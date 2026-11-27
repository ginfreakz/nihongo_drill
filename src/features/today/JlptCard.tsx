import { useEffect, useMemo, useRef, useState } from 'react'
import { JLPT_COUNTS, JLPT_LEVELS, type JlptLevel } from '../../data/jlpt'
import type { AppSettings } from '../../db/schema'
import { useCardsByItem, useVocabMap } from '../../hooks'
import { isHiraganaDone } from '../../lib/kanaProgress'
import { jlptStats, levelToStart, projectN3, startJlptLevel } from '../../srs/jlpt'
import { newPerDay } from '../../srs/vocab'
import { Button, Card, cx } from '../../components/ui'

/** Progress toward N3: per-level bars, projected finish date, and automatic level unlocking. */
export function JlptCard({ settings, today }: { settings: AppSettings; today: string }) {
  const vocab = useVocabMap()
  const cardsByItem = useCardsByItem()
  const [busy, setBusy] = useState<JlptLevel | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const autoStarted = useRef(new Set<string>())

  const stats = useMemo(() => (vocab && cardsByItem ? jlptStats(vocab.values(), cardsByItem) : null), [vocab, cardsByItem])
  const hiraganaDone = isHiraganaDone(settings)
  const due = stats ? levelToStart(settings, stats, hiraganaDone) : undefined

  const start = async (level: JlptLevel, auto: boolean) => {
    setBusy(level)
    try {
      const added = await startJlptLevel(level, settings)
      setMessage(
        `${auto ? '🎉 ' : ''}Kosakata ${level} (${added} kata) masuk ke deck. Tiap hari muncul ${newPerDay(settings)} kata baru, mulai dari yang paling sering dipakai.`,
      )
    } finally {
      setBusy(null)
    }
  }

  // Add the next level automatically once its condition is met.
  useEffect(() => {
    if (!due || busy || autoStarted.current.has(due)) return
    autoStarted.current.add(due)
    void start(due, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [due, busy])

  if (!stats) return null
  const started = settings.jlptStarted ?? []
  const projection = projectN3(stats, settings, today)
  const nothingYet = started.length === 0

  return (
    <Card>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Menuju N3 🎯</h2>
        {!nothingYet && (
          <span className="text-sm text-stone-500">perkiraan semua kata dipelajari: <b className="text-stone-700 dark:text-stone-300">{projection.label}</b></span>
        )}
      </div>
      {message && <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{message}</p>}
      <div className="mt-3 space-y-2.5">
        {JLPT_LEVELS.map((level) => {
          const s = stats[level]
          const isStarted = started.includes(level)
          const knownPct = (s.known / s.total) * 100
          const startedPct = (s.started / s.total) * 100
          return (
            <div key={level}>
              <div className="flex items-baseline justify-between text-sm">
                <span className={cx('font-semibold', !isStarted && 'text-stone-400')}>{level}</span>
                <span className="text-xs text-stone-500 tabular-nums">
                  {isStarted ? `${s.known} dikenal · ${s.started} dipelajari / ${JLPT_COUNTS[level]} kata` : `${JLPT_COUNTS[level]} kata · belum dimulai`}
                </span>
              </div>
              <div className="relative mt-1 h-2 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
                <div className="absolute inset-y-0 left-0 bg-amber-300 dark:bg-amber-700" style={{ width: `${startedPct}%` }} />
                <div className="absolute inset-y-0 left-0 bg-emerald-500" style={{ width: `${knownPct}%` }} />
              </div>
            </div>
          )
        })}
      </div>
      {nothingYet && (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-stone-500">
            {hiraganaDone
              ? 'Hiragana sudah kamu kuasai. Kosakata N5 akan ditambahkan otomatis.'
              : 'Kosakata N5 otomatis ditambahkan setelah hiragana dikuasai (seperti hari ke-4 di routine). Sudah bisa membaca hiragana? Mulai sekarang saja.'}
          </p>
          <Button variant="secondary" onClick={() => start('N5', false)} disabled={busy !== null}>
            {busy === 'N5' ? 'Menambahkan…' : 'Mulai kosakata N5 sekarang'}
          </Button>
        </div>
      )}
      {!nothingYet && (
        <p className="mt-3 text-xs text-stone-500">
          Kuning = sudah mulai dipelajari, hijau = sudah dikenal. Level berikutnya terbuka otomatis saat 90% kata level sebelumnya sudah mulai dipelajari.
          Tempo: {newPerDay(settings)} kata baru per hari (ubah di Pengaturan).
        </p>
      )}
    </Card>
  )
}
