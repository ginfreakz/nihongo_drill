import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Word } from '../../data/words'
import { addToDaily, saveWordStat } from '../../db/repo'
import type { AppSettings, WordStat } from '../../db/schema'
import { dayKey } from '../../lib/day'
import { AMBIGUOUS_WAIT_MS } from '../../lib/kanaMatch'
import { speak } from '../../lib/tts'
import { displayRomaji, matchWord } from '../../lib/wordMatch'
import { availableWords, isWordKnown, pickWord, recordWordAttempt } from '../../lib/wordProgress'
import { Button, Card, cx } from '../../components/ui'
import { SessionHeader, Summary, useCombo, useSessionClock } from './session'

interface Result {
  word: string
  ok: boolean
  ms: number
}

export function WordSession({
  settings,
  initialStats,
  durationSec,
}: {
  settings: AppSettings
  initialStats: Map<string, WordStat>
  durationSec: number
}) {
  const navigate = useNavigate()
  const [pool] = useState(() => availableWords(settings))
  const statsRef = useRef(initialStats)
  const recentRef = useRef<string[]>([])

  const choose = useCallback(() => {
    const w = pickWord(pool, statsRef.current, recentRef.current)
    recentRef.current = [...recentRef.current, w.kana].slice(-8)
    return w
  }, [pool])

  const [current, setCurrent] = useState<Word | undefined>(() => (pool.length ? choose() : undefined))
  const [shownAt, setShownAt] = useState(() => performance.now())
  const [value, setValue] = useState('')
  const [preview, setPreview] = useState('')
  const [missed, setMissed] = useState(false)
  const [last, setLast] = useState<{ word: Word; ok: boolean } | null>(null)
  const [results, setResults] = useState<Result[]>([])
  const clock = useSessionClock(durationSec)
  const combo = useCombo()
  const inputRef = useRef<HTMLInputElement>(null)
  const recorded = useRef(false)
  const ambiguousTimer = useRef<number | undefined>(undefined)
  const lastAmbiguous = useRef('')
  const say = (text: string) => speak(text, { voiceURI: settings.ttsVoiceURI, rate: settings.ttsRate })

  useEffect(() => () => window.clearTimeout(ambiguousTimer.current), [])

  if (!current) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-4">
        <Card>
          <p className="mb-3">Belum ada kata yang bisa dibaca dengan huruf yang sudah terbuka. Latih kana dulu, ya!</p>
          <Link to="/kana">
            <Button>Ke latihan kana</Button>
          </Link>
        </Card>
      </div>
    )
  }

  const recordOnce = (ok: boolean) => {
    if (recorded.current) return
    recorded.current = true
    const now = Date.now()
    const ms = performance.now() - shownAt
    const updated = recordWordAttempt(statsRef.current.get(current.kana), current.kana, ok, ms, now)
    statsRef.current.set(current.kana, updated)
    void saveWordStat(updated)
    void addToDaily({ kanaAttempts: 1, kanaCorrect: ok ? 1 : 0 }, dayKey(now))
    setResults((r) => [...r, { word: current.kana, ok, ms }])
    combo.hit(ok)
  }

  const next = (carry = '') => {
    window.clearTimeout(ambiguousTimer.current)
    lastAmbiguous.current = ''
    recorded.current = false
    setMissed(false)
    const w = choose()
    setCurrent(w)
    setShownAt(performance.now())
    // Re-evaluate any keystrokes that already belong to the next word.
    if (carry) {
      const m = matchWord(carry, w.kana)
      setValue(carry)
      setPreview(m.preview)
    } else {
      setValue('')
      setPreview('')
    }
  }

  const succeed = (carry = '') => {
    recordOnce(true)
    if (settings.autoSpeak) say(current.kana)
    setLast({ word: current, ok: !missed })
    next(carry)
  }

  const fail = () => {
    recordOnce(false)
    setMissed(true)
    setValue('')
    setPreview('')
    if (settings.autoSpeak) say(current.kana)
  }

  const handleChange = (raw: string) => {
    clock.markActivity()
    window.clearTimeout(ambiguousTimer.current)
    const v = raw.toLowerCase().replace(/[^a-z'-]/g, '')
    const m = matchWord(v, current.kana)
    setValue(v)
    setPreview(m.preview)
    if (m.result === 'exact') succeed()
    else if (m.result === 'exact-ambiguous') {
      lastAmbiguous.current = v
      ambiguousTimer.current = window.setTimeout(() => succeed(), AMBIGUOUS_WAIT_MS)
    } else if (m.result === 'wrong') {
      const prev = lastAmbiguous.current
      if (prev && v.startsWith(prev)) succeed(v.slice(prev.length))
      else fail()
    }
    if (m.result !== 'exact-ambiguous') lastAmbiguous.current = ''
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      const m = matchWord(value, current.kana)
      if (m.result === 'exact' || m.result === 'exact-ambiguous') succeed()
      else if (value) fail()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      if (!missed) fail()
    }
  }

  if (clock.finished) {
    const correct = results.filter((r) => r.ok)
    const wrongWords = [...new Set(results.filter((r) => !r.ok).map((r) => r.word))]
    const knownNow = pool.filter((w) => isWordKnown(statsRef.current.get(w.kana))).length
    return (
      <Summary
        mode="words"
        correct={correct.length}
        total={results.length}
        avgMs={correct.length ? correct.reduce((a, r) => a + r.ms, 0) / correct.length : 0}
        elapsed={clock.elapsed}
        bestCombo={combo.best}
        banner={
          <p className="text-center text-sm text-stone-500">
            Kamu sudah lancar membaca <b>{knownNow}</b> dari {pool.length} kata yang tersedia.
          </p>
        }
        trickyTitle="Kata yang perlu diulang"
        tricky={wrongWords.slice(0, 10).map((w) => ({ label: w, sub: displayRomaji(w) }))}
        onAgain={() => navigate(0)}
      />
    )
  }

  const correctCount = results.filter((r) => r.ok).length
  const seen = statsRef.current.get(current.kana)

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 pt-4 pb-4">
      <SessionHeader
        onEnd={clock.finish}
        correct={correctCount}
        wrong={results.length - correctCount}
        elapsed={clock.elapsed}
        durationSec={durationSec}
        combo={combo.combo}
        milestone={combo.milestone}
      />

      <div className="flex flex-1 flex-col items-center justify-center gap-5 py-6">
        <div className="flex items-center gap-2 text-xs text-stone-400">
          {current.anime && <span className="rounded-full bg-shu-50 px-2 py-0.5 text-shu-700 dark:bg-shu-700/20 dark:text-shu-100">🎌 sering di anime</span>}
          {!seen && <span className="rounded-full bg-stone-200 px-2 py-0.5 dark:bg-stone-800">kata baru</span>}
        </div>
        <div
          key={shownAt}
          className={cx('font-jp animate-pop text-center text-6xl leading-tight font-medium select-none sm:text-7xl', missed && 'text-shu-600')}
        >
          <span key={missed ? 'missed' : 'ok'} className={cx('inline-block', missed && 'animate-shake')}>
            {current.kana}
          </span>
        </div>

        <div className="h-8 text-center">
          {missed ? (
            <span className="text-lg font-semibold text-shu-600">
              {displayRomaji(current.kana)} <span className="font-normal text-stone-500">= {current.meaning}</span>
            </span>
          ) : (
            <span className="font-jp text-2xl text-stone-400">{preview}</span>
          )}
        </div>

        <input
          ref={inputRef}
          autoFocus
          value={value}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => window.setTimeout(() => inputRef.current?.focus(), 50)}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label="Ketik bacaan dalam romaji"
          placeholder="ketik bacaannya…"
          className={cx(
            'w-full max-w-sm rounded-2xl border-2 bg-white px-4 py-3 text-center text-2xl tracking-wider outline-none dark:bg-stone-900',
            missed ? 'border-shu-500' : 'border-stone-300 focus:border-stone-500 dark:border-stone-700',
          )}
        />

        <div className="min-h-16 w-full max-w-sm">
          {last && (
            <button
              type="button"
              key={last.word.kana + results.length}
              onClick={() => say(last.word.kana)}
              className="animate-pop flex w-full items-baseline justify-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-stone-100 dark:hover:bg-stone-900"
              title="Dengar lagi"
            >
              <span className={last.ok ? 'text-emerald-600' : 'text-amber-600'}>{last.ok ? '✓' : '↺'}</span>
              <span className="font-jp text-lg">{last.word.kana}</span>
              <span className="text-stone-500">{displayRomaji(last.word.kana)}</span>
              <span className="text-stone-700 dark:text-stone-300">= {last.word.meaning}</span>
            </button>
          )}
        </div>

        <p className="text-center text-xs text-stone-400">
          Ketik romaji sesuai kana (mis. ありがとう = arigatou, ー = huruf vokal atau "-") · Esc = lihat jawaban
        </p>
      </div>
    </div>
  )
}
