import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { KanjiEntry } from '../../data/kanji'
import type { AppSettings, SrsCard, VocabItem } from '../../db/schema'
import { formatInterval, GRADES, previewIntervals, Rating, type Grade } from '../../srs/scheduler'
import { KanjiDetail } from '../../components/KanjiDetail'
import { Button, Card, cx } from '../../components/ui'
import { GRADE_LABEL, GRADE_STYLE } from './grades'

const SLOW_MS = 10_000
const REVEAL_MS = 30_000

/** Kanji flashcard: see the kanji, recall its meaning (and a reading if you can), reveal, self-grade. */
export function KanjiReviewCard({
  card,
  entry,
  vocab,
  settings,
  onGrade,
}: {
  card: SrsCard
  entry: KanjiEntry | undefined
  vocab: Map<string, VocabItem>
  settings: AppSettings
  onGrade: (g: Grade, ms: number) => void
}) {
  const shownAt = useRef(performance.now())
  const [revealed, setRevealed] = useState(false)
  const [answerMs, setAnswerMs] = useState(0)
  const intervals = useMemo(() => previewIntervals(card), [card])
  const suggested: Grade = answerMs > SLOW_MS ? Rating.Hard : Rating.Good

  const reveal = useCallback(() => {
    setAnswerMs(performance.now() - shownAt.current)
    setRevealed(true)
  }, [])

  useEffect(() => {
    if (revealed) return
    const t = window.setTimeout(reveal, REVEAL_MS)
    return () => window.clearTimeout(t)
  }, [revealed, reveal])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!revealed) {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault()
          reveal()
        }
        return
      }
      const n = Number(e.key)
      if (n >= 1 && n <= 4) onGrade(GRADES[n - 1], answerMs)
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        onGrade(suggested, answerMs)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [revealed, reveal, onGrade, answerMs, suggested])

  if (!entry) {
    return (
      <Card className="mt-6">
        Data kanji tidak ditemukan.
        <Button className="ml-2" onClick={() => onGrade(Rating.Good, 0)}>
          Lewati
        </Button>
      </Card>
    )
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 py-6 text-center">
      <p className="text-xs tracking-wide text-stone-500 uppercase">
        Kanji · apa artinya?
        <span className="ml-2 rounded-full bg-stone-200 px-2 py-0.5 normal-case dark:bg-stone-800">{entry.level}</span>
      </p>
      <div className="font-jp text-[7rem] leading-none font-medium">{entry.char}</div>
      {!revealed ? (
        <Button onClick={reveal} className="px-8 py-3 text-base">
          Lihat jawaban (Spasi)
        </Button>
      ) : (
        <div className="animate-pop w-full max-w-lg space-y-4">
          <Card>
            <KanjiDetail entry={entry} inDeck={new Set(vocab.keys())} voiceURI={settings.ttsVoiceURI} rate={settings.ttsRate} />
          </Card>
          <div className="grid grid-cols-4 gap-2">
            {GRADES.map((g, i) => (
              <button
                key={g}
                type="button"
                onClick={() => onGrade(g, answerMs)}
                className={cx(
                  'flex flex-col items-center rounded-xl border-2 bg-white py-2 text-sm font-semibold dark:bg-stone-900',
                  GRADE_STYLE[g],
                  g === suggested && 'ring-2 ring-stone-500 ring-offset-2 dark:ring-offset-stone-950',
                )}
              >
                <span>
                  {i + 1}. {GRADE_LABEL[g]}
                </span>
                <span className="text-xs font-normal opacity-70">{formatInterval(intervals[g])}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-stone-400">Ingat artinya? Enter = ya (bergaris) · 1 = lupa · 2–4 untuk memilih sendiri</p>
        </div>
      )}
    </div>
  )
}
