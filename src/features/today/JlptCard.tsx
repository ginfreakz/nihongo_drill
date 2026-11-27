import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { JLPT_COUNTS, JLPT_LEVELS, type JlptLevel } from '../../data/jlpt'
import { KANJI_COUNTS, loadKanji } from '../../data/kanji'
import { db, type AppSettings } from '../../db/schema'
import { useCardsByItem, useVocabMap } from '../../hooks'
import { isHiraganaDone } from '../../lib/kanaProgress'
import { jlptStats, levelToStart, projectN3, startJlptLevel } from '../../srs/jlpt'
import { KANJI_LAG_DAYS, kanjiLevelToStart, kanjiStats, newKanjiPerDay, startKanjiLevel } from '../../srs/kanji'
import { newPerDay } from '../../srs/vocab'
import { Button, Card, cx } from '../../components/ui'

function Bar({ started, known, total }: { started: number; known: number; total: number }) {
  return (
    <div className="relative h-2 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
      <div className="absolute inset-y-0 left-0 bg-amber-300 dark:bg-amber-700" style={{ width: `${(started / total) * 100}%` }} />
      <div className="absolute inset-y-0 left-0 bg-emerald-500" style={{ width: `${(known / total) * 100}%` }} />
    </div>
  )
}

/** Progress toward N3: words and kanji per level, projected date, and automatic level unlocking. */
export function JlptCard({ settings, today }: { settings: AppSettings; today: string }) {
  const vocab = useVocabMap()
  const cardsByItem = useCardsByItem()
  const kanjiCards = useLiveQuery(() => db.cards.where('deck').equals('kanji').toArray(), [])
  const [kanjiLevels, setKanjiLevels] = useState<Map<string, JlptLevel> | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const autoStarted = useRef(new Set<string>())

  useEffect(() => {
    void loadKanji().then((list) => setKanjiLevels(new Map(list.map((k) => [k.char, k.level]))))
  }, [])

  const stats = useMemo(() => (vocab && cardsByItem ? jlptStats(vocab.values(), cardsByItem) : null), [vocab, cardsByItem])
  const kStats = useMemo(() => (kanjiCards && kanjiLevels ? kanjiStats(kanjiCards, kanjiLevels) : null), [kanjiCards, kanjiLevels])
  const hiraganaDone = isHiraganaDone(settings)
  const dueVocab = stats ? levelToStart(settings, stats, hiraganaDone) : undefined
  const dueKanji = kStats ? kanjiLevelToStart(settings, kStats, today) : undefined

  const startVocab = async (level: JlptLevel, auto: boolean) => {
    setBusy(true)
    try {
      const added = await startJlptLevel(level, settings)
      setMessage(
        `${auto ? '🎉 ' : ''}Kosakata ${level} (${added} kata) masuk ke deck. Tiap hari muncul ${newPerDay(settings)} kata baru, mulai dari yang paling sering dipakai.`,
      )
    } finally {
      setBusy(false)
    }
  }

  const startKanji = async (level: JlptLevel, auto: boolean) => {
    setBusy(true)
    try {
      const added = await startKanjiLevel(level, settings)
      setMessage(`${auto ? '🎉 ' : ''}Kanji ${level} (${added} kanji) masuk ke deck: ${newKanjiPerDay(settings)} kanji baru per hari, diselipkan di review.`)
    } finally {
      setBusy(false)
    }
  }

  // Add the next level automatically once its condition is met.
  useEffect(() => {
    if (busy) return
    if (dueVocab && !autoStarted.current.has(`v${dueVocab}`)) {
      autoStarted.current.add(`v${dueVocab}`)
      void startVocab(dueVocab, true)
    } else if (dueKanji && !autoStarted.current.has(`k${dueKanji}`)) {
      autoStarted.current.add(`k${dueKanji}`)
      void startKanji(dueKanji, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dueVocab, dueKanji, busy])

  if (!stats || !kStats) return null
  const started = settings.jlptStarted ?? []
  const kanjiStarted = settings.kanjiStarted ?? []
  const projection = projectN3(stats, settings, today)
  const nothingYet = started.length === 0

  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Menuju N3 🎯</h2>
        {!nothingYet && (
          <span className="text-sm text-stone-500">
            perkiraan semua kata dipelajari: <b className="text-stone-700 dark:text-stone-300">{projection.label}</b>
          </span>
        )}
      </div>
      {message && <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{message}</p>}
      <div className="mt-3 space-y-3">
        {JLPT_LEVELS.map((level) => {
          const s = stats[level]
          const k = kStats[level]
          const isStarted = started.includes(level)
          const kanjiOn = kanjiStarted.includes(level)
          return (
            <div key={level} className="grid grid-cols-[2.5rem_1fr] items-center gap-x-3 gap-y-1">
              <span className={cx('row-span-2 font-semibold', !isStarted && 'text-stone-400')}>{level}</span>
              <div>
                <div className="flex justify-between text-xs text-stone-500 tabular-nums">
                  <span>Kata</span>
                  <span>{isStarted ? `${s.known} dikenal · ${s.started} dipelajari / ${JLPT_COUNTS[level]}` : `${JLPT_COUNTS[level]} kata · belum dimulai`}</span>
                </div>
                <Bar started={s.started} known={s.known} total={s.total} />
              </div>
              <div>
                <div className="flex justify-between text-xs text-stone-500 tabular-nums">
                  <span>Kanji</span>
                  <span>
                    {kanjiOn
                      ? `${k.known} dikenal · ${k.started} dipelajari / ${KANJI_COUNTS[level]}`
                      : isStarted
                        ? `${KANJI_COUNTS[level]} kanji · mulai ${KANJI_LAG_DAYS} hari setelah kosakata`
                        : `${KANJI_COUNTS[level]} kanji`}
                  </span>
                </div>
                <Bar started={k.started} known={k.known} total={k.total} />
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
          <Button variant="secondary" onClick={() => startVocab('N5', false)} disabled={busy}>
            {busy ? 'Menambahkan…' : 'Mulai kosakata N5 sekarang'}
          </Button>
        </div>
      )}
      {!nothingYet && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="flex-1 text-xs text-stone-500">
            Kuning = mulai dipelajari, hijau = dikenal (lolos interval ≥ 7 hari). Level berikutnya terbuka otomatis saat 90% level sebelumnya sudah
            mulai dipelajari. Tempo: {newPerDay(settings)} kata + {newKanjiPerDay(settings)} kanji baru per hari.
          </p>
          {started.includes('N5') && !kanjiStarted.includes('N5') && (
            <Button variant="secondary" onClick={() => startKanji('N5', false)} disabled={busy}>
              Mulai kanji N5 sekarang
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}
