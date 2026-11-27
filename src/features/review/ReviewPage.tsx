import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { db, type AppSettings, type SrsCard, type VocabItem } from '../../db/schema'
import { emptyDaily } from '../../db/repo'
import { useSettings } from '../../hooks'
import { dayKey } from '../../lib/day'
import { speak } from '../../lib/tts'
import { displayRomaji, matchTokens, normalizeWordInput, tokenize, type Token } from '../../lib/wordMatch'
import {
  buildQueue,
  formatInterval,
  mergeQueues,
  GRADES,
  nextInSession,
  previewIntervals,
  Rating,
  State,
  type Grade,
} from '../../srs/scheduler'
import { newRemainingToday, recordReview, updateVocabMeaning, VOCAB_DECK } from '../../srs/vocab'
import { KANJI_DECK, newKanjiRemainingToday } from '../../srs/kanji'
import { loadKanji, type KanjiEntry } from '../../data/kanji'
import { KanjiReviewCard } from './KanjiReviewCard'
import { GRADE_LABEL, GRADE_STYLE } from './grades'
import { Furigana } from '../../components/Furigana'
import { Button, Card, cx } from '../../components/ui'
import { useSessionClock } from '../kana/session'

/** Speed Focus (from the routine's Anki setup): warn at 15 s, reveal at 30 s. */
const WARN_MS = 15_000
const REVEAL_MS = 30_000
const SLOW_MS = 10_000

interface SessionData {
  queue: SrsCard[]
  vocab: Map<string, VocabItem>
  kanji: Map<string, KanjiEntry>
}

export function ReviewPage() {
  const settings = useSettings()
  const [data, setData] = useState<SessionData | null>(null)

  useEffect(() => {
    if (!settings || data) return
    void (async () => {
      const [cards, kanjiCards, vocabList, daily, kanji] = await Promise.all([
        db.cards.where('deck').equals(VOCAB_DECK).toArray(),
        db.cards.where('deck').equals(KANJI_DECK).toArray(),
        db.vocab.toArray(),
        db.daily.get(dayKey()),
        loadKanji(),
      ])
      const today = daily ?? emptyDaily(dayKey())
      const now = Date.now()
      const queue = mergeQueues(
        buildQueue(cards, now, newRemainingToday(settings, today)),
        buildQueue(kanjiCards, now, newKanjiRemainingToday(settings, today)),
      )
      setData({ queue, vocab: new Map(vocabList.map((v) => [v.id, v])), kanji: new Map(kanji.map((k) => [k.char, k])) })
    })()
  }, [settings, data])

  if (!settings || !data) return null
  return <ReviewSession settings={settings} initial={data} />
}

function ReviewSession({ settings, initial }: { settings: AppSettings; initial: SessionData }) {
  const [queue, setQueue] = useState(initial.queue)
  const [vocab, setVocab] = useState(initial.vocab)
  const [now, setNow] = useState(() => Date.now())
  const [done, setDone] = useState<{ grade: Grade }[]>([])
  // Review time is not counted toward the kana drill goal.
  const clock = useSessionClock(0, { countKanaTime: false })

  // Re-check every few seconds so learning cards reappear when they come due.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 5000)
    return () => window.clearInterval(id)
  }, [])

  const current = nextInSession(queue, now)

  const grade = useCallback(
    async (card: SrsCard, g: Grade, ms: number) => {
      clock.markActivity()
      const updated = await recordReview(card, g, ms)
      const t = Date.now()
      setDone((d) => [...d, { grade: g }])
      setQueue((q) => {
        const rest = q.filter((c) => c.id !== card.id)
        // Learning cards (e.g. after "Lupa") come back in this session after their 10-minute step.
        const stillLearning = updated.state === State.Learning || updated.state === State.Relearning
        return stillLearning ? [...rest, updated] : rest
      })
      setNow(t)
    },
    [clock],
  )

  const later = queue.filter((c) => !current || c.id !== current.id)
  const waitingMs = !current && queue.length ? Math.min(...queue.map((c) => c.due)) - now : 0

  if (!current) {
    const again = done.filter((d) => d.grade === Rating.Again).length
    return (
      <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-4 py-8">
        <h1 className="text-center text-2xl font-bold">{done.length ? 'Review selesai 🎉' : 'Tidak ada kartu untuk sekarang'}</h1>
        <Card className="space-y-2 text-center">
          {done.length > 0 && (
            <p>
              {done.length} kartu di-review · {done.length - again} ingat · {again} lupa
            </p>
          )}
          {queue.length > 0 ? (
            <p className="text-sm text-stone-500">
              {queue.length} kartu sedang dipelajari dan kembali dalam ±{formatInterval(waitingMs)}. Kamu bisa menunggu di sini atau kembali nanti.
            </p>
          ) : (
            <p className="text-sm text-stone-500">Kartu berikutnya dijadwalkan otomatis. Sampai besok!</p>
          )}
        </Card>
        <Link to="/" className="mx-auto">
          <Button>Ke Hari Ini</Button>
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4 pt-4 pb-4">
      <div className="flex items-center justify-between gap-2 text-sm text-stone-500">
        <Link to="/" className="rounded-lg px-2 py-1 font-semibold hover:bg-stone-100 dark:hover:bg-stone-800">
          ✕ Selesai
        </Link>
        <span className="tabular-nums">
          {done.length} selesai · {later.length + 1} tersisa
        </span>
        <span className="text-xs">
          {current.state === State.New ? (current.deck === KANJI_DECK ? '🆕 kanji baru' : '🆕 kata baru') : current.state === State.Review ? 'review' : 'belajar'}
        </span>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
        <div className="h-full bg-shu-500 transition-all" style={{ width: `${Math.min(100, (done.length / Math.max(1, done.length + queue.length)) * 100)}%` }} />
      </div>
      {current.deck === KANJI_DECK ? (
        <KanjiReviewCard
          key={`${current.id}-${current.reps}-${done.length}`}
          card={current}
          entry={initial.kanji.get(current.itemId)}
          vocab={vocab}
          settings={settings}
          onGrade={(g, ms) => void grade(current, g, ms)}
        />
      ) : (
      <ReviewCard
        key={`${current.id}-${current.reps}-${done.length}`}
        card={current}
        item={vocab.get(current.itemId)}
        settings={settings}
        onActivity={clock.markActivity}
        onGrade={(g, ms) => void grade(current, g, ms)}
        onMeaningChange={(m) => {
          void updateVocabMeaning(current.itemId, m)
          setVocab((v) => {
            const next = new Map(v)
            const it = next.get(current.itemId)
            if (it) next.set(current.itemId, { ...it, meaning: m })
            return next
          })
        }}
      />
      )}
    </div>
  )
}

function ReviewCard({
  card,
  item,
  settings,
  onActivity,
  onGrade,
  onMeaningChange,
}: {
  card: SrsCard
  item: VocabItem | undefined
  settings: AppSettings
  onActivity: () => void
  onGrade: (g: Grade, ms: number) => void
  onMeaningChange: (meaning: string) => void
}) {
  const shownAt = useRef(performance.now())
  const [phase, setPhase] = useState<'question' | 'answer'>('question')
  const [answerMs, setAnswerMs] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [value, setValue] = useState('')
  const [preview, setPreview] = useState('')
  const [slips, setSlips] = useState(0)
  const [gaveUp, setGaveUp] = useState(false)
  const intervals = useMemo(() => previewIntervals(card), [card])

  const readingTokens = useMemo<Token[] | null>(() => {
    if ((card.cardType !== 'reading' && card.cardType !== 'word') || !item) return null
    try {
      return tokenize(item.reading)
    } catch {
      return null // unusual kana: fall back to a plain flashcard
    }
  }, [card.cardType, item])
  const typing = !!readingTokens

  const reveal = useCallback(
    (byTimeout = false) => {
      setAnswerMs(performance.now() - shownAt.current)
      if (byTimeout && typing) setGaveUp(true)
      setPhase('answer')
      if (settings.autoSpeak && item) speak(item.reading, { voiceURI: settings.ttsVoiceURI, rate: settings.ttsRate })
    },
    [typing, settings, item],
  )

  useEffect(() => {
    if (phase !== 'question') return
    const id = window.setInterval(() => {
      const e = performance.now() - shownAt.current
      setElapsed(e)
      if (e >= REVEAL_MS) reveal(true)
    }, 250)
    return () => window.clearInterval(id)
  }, [phase, reveal])

  const suggested: Grade = (() => {
    if (typing) {
      if (gaveUp) return Rating.Again
      if (slips > 0) return Rating.Hard
    }
    return answerMs > SLOW_MS ? Rating.Hard : Rating.Good
  })()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (phase === 'question') {
        if (!typing && (e.key === ' ' || e.key === 'Enter')) {
          e.preventDefault()
          reveal()
        }
        return
      }
      if (target.tagName === 'TEXTAREA') return
      const n = Number(e.key)
      if (n >= 1 && n <= 4) onGrade(GRADES[n - 1], answerMs)
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        onGrade(suggested, answerMs)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, typing, reveal, onGrade, answerMs, suggested])

  if (!item) {
    return (
      <Card className="mt-6">
        Data kata untuk kartu ini tidak ditemukan.
        <Button className="ml-2" onClick={() => onGrade(Rating.Good, 0)}>
          Lewati
        </Button>
      </Card>
    )
  }

  const handleChange = (raw: string) => {
    onActivity()
    const v = normalizeWordInput(raw)
    const m = matchTokens(v, readingTokens!)
    if (m.result === 'wrong') {
      setSlips((s) => s + 1)
      return
    }
    setValue(v)
    setPreview(m.preview)
    if (m.result === 'exact' || m.result === 'exact-ambiguous') reveal()
  }

  const warn = phase === 'question' && elapsed >= WARN_MS

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 py-6 text-center">
      <p className="text-xs tracking-wide text-stone-500 uppercase">
        {card.cardType === 'reading' ? 'Bagaimana cara bacanya?' : card.cardType === 'word' ? 'Ketik bacaannya, sambil ingat artinya' : 'Apa artinya?'}
        {item.level && <span className="ml-2 rounded-full bg-stone-200 px-2 py-0.5 normal-case dark:bg-stone-800">{item.level}</span>}
      </p>
      <div className={cx('font-jp text-6xl leading-[1.6] font-medium transition-colors', warn && 'text-amber-600')}>
        {card.cardType === 'meaning' || phase === 'answer' ? <Furigana surface={item.word} reading={item.reading} /> : item.word}
      </div>

      {phase === 'question' && typing && (
        <>
          <div className="font-jp min-h-8 text-2xl text-emerald-700 dark:text-emerald-400">{preview}</div>
          <input
            autoFocus
            value={value}
            onChange={(e) => handleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                setGaveUp(true)
                reveal()
              }
            }}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="ketik bacaannya…"
            aria-label="Ketik bacaan dalam romaji"
            className={cx(
              'w-full max-w-sm rounded-2xl border-2 bg-white px-4 py-3 text-center text-2xl outline-none dark:bg-stone-900',
              warn ? 'border-amber-400' : 'border-stone-300 focus:border-stone-500 dark:border-stone-700',
            )}
          />
          <p className="text-xs text-stone-400">{slips > 0 ? `${slips} huruf salah · ` : ''}Esc = tidak tahu</p>
        </>
      )}

      {phase === 'question' && !typing && (
        <Button onClick={() => reveal()} className="px-8 py-3 text-base">
          Lihat jawaban (Spasi)
        </Button>
      )}

      {phase === 'answer' && (
        <div className="animate-pop w-full space-y-4">
          <div>
            <p className="text-sm text-stone-500">{displayRomajiSafe(item.reading)}</p>
            <MeaningText meaning={item.meaning} onChange={onMeaningChange} />
            {item.note && <p className="mt-1 text-sm text-stone-500">{item.note}</p>}
          </div>
          {item.context && (
            <div className="mx-auto max-w-lg rounded-xl bg-stone-100 px-4 py-2 text-left dark:bg-stone-800/60">
              <p className="font-jp text-lg">{item.context}</p>
              {item.contextSource && <p className="text-xs text-stone-500">🎵 {item.contextSource}</p>}
            </div>
          )}
          <div className="mx-auto grid max-w-lg grid-cols-4 gap-2">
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
          <p className="text-xs text-stone-400">
            {card.cardType === 'word' && suggested !== Rating.Again
              ? 'Ingat artinya? Enter = ya (pilihan bergaris) · 1 = lupa artinya · 2–4 untuk memilih sendiri'
              : 'Enter/Spasi = pilihan yang disarankan (bergaris) · 1–4 untuk memilih sendiri'}
          </p>
        </div>
      )}
    </div>
  )
}

function displayRomajiSafe(reading: string): string {
  try {
    return displayRomaji(reading)
  } catch {
    return ''
  }
}

function MeaningText({ meaning, onChange }: { meaning: string; onChange: (m: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(meaning)
  if (editing) {
    return (
      <div className="mx-auto mt-2 flex max-w-lg gap-2">
        <textarea
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={2}
          className="flex-1 rounded-lg border border-stone-300 bg-white p-2 text-sm dark:border-stone-700 dark:bg-stone-900"
        />
        <Button
          onClick={() => {
            onChange(draft.trim() || meaning)
            setEditing(false)
          }}
        >
          Simpan
        </Button>
      </div>
    )
  }
  return (
    <p className="mt-1 text-xl">
      {meaning}{' '}
      <button type="button" onClick={() => setEditing(true)} className="align-middle text-xs text-stone-400 underline" title="Ubah arti">
        ubah
      </button>
    </p>
  )
}
