import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { AppSettings } from '../../db/schema'
import { useSettings, useSong } from '../../hooks'
import { lineTypingTokens, type LyricLine } from '../../lib/japanese/analyze'
import { hasKanji } from '../../lib/japanese/text'
import { AMBIGUOUS_WAIT_MS } from '../../lib/kanaMatch'
import { speak } from '../../lib/tts'
import { matchTokens, normalizeWordInput, tokensRomaji, type Token } from '../../lib/wordMatch'
import { Furigana } from '../../components/Furigana'
import { Card, Segmented, cx } from '../../components/ui'
import { SessionHeader, Summary, useCombo, useSessionClock } from '../kana/session'
import { useSongAnalysis } from './useAnalysis'

interface DrillLine {
  line: LyricLine
  tokens: Token[]
}

export function SongDrillPage() {
  const { id } = useParams()
  const song = useSong(id)
  const settings = useSettings()
  const analysis = useSongAnalysis(song, { needDict: false })

  const lines = useMemo<DrillLine[]>(() => {
    if (analysis.status !== 'ready') return []
    return analysis.lines.map((line) => ({ line, tokens: lineTypingTokens(line) })).filter((l) => l.tokens.length > 0)
  }, [analysis])

  if (song === null) return <Card className="m-4">Lagu tidak ditemukan.</Card>
  if (!song || !settings) return null
  if (analysis.status === 'error') return <Card className="m-4">{analysis.error}</Card>
  if (analysis.status === 'loading') return <Card className="m-4 text-sm text-stone-500">Memuat penganalisis bahasa Jepang…</Card>
  if (!lines.length) return <Card className="m-4">Tidak ada baris berbahasa Jepang untuk dilatih.</Card>

  return <LineDrill songId={song.id} lines={lines} settings={settings} />
}

function LineDrill({ songId, lines, settings }: { songId: string; lines: DrillLine[]; settings: AppSettings }) {
  const navigate = useNavigate()
  const [idx, setIdx] = useState(0)
  const [value, setValue] = useState('')
  const [preview, setPreview] = useState('')
  const [shake, setShake] = useState(0)
  const [mistakesHere, setMistakesHere] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [showFurigana, setShowFurigana] = useState(true)
  const [results, setResults] = useState<{ ok: boolean; ms: number }[]>([])
  const [totalMistakes, setTotalMistakes] = useState(0)
  const clock = useSessionClock(0)
  const combo = useCombo()
  const startedAt = useRef(performance.now())
  const ambiguous = useRef<number | undefined>(undefined)
  const inputRef = useRef<HTMLInputElement>(null)

  const current = lines[idx]

  const finishLine = () => {
    window.clearTimeout(ambiguous.current)
    const ok = mistakesHere === 0 && !revealed
    setResults((r) => [...r, { ok, ms: performance.now() - startedAt.current }])
    combo.hit(ok)
    if (settings.autoSpeak) speak(current.line.text, { voiceURI: settings.ttsVoiceURI, rate: settings.ttsRate })
    if (idx + 1 >= lines.length) {
      clock.finish()
      return
    }
    setIdx(idx + 1)
    setValue('')
    setPreview('')
    setMistakesHere(0)
    setRevealed(false)
    startedAt.current = performance.now()
  }

  const handleChange = (raw: string) => {
    clock.markActivity()
    const v = normalizeWordInput(raw)
    const m = matchTokens(v, current.tokens)
    if (m.result === 'wrong') {
      // A pending final "n" followed by another key means the line was complete.
      if (ambiguous.current !== undefined && matchTokens(value, current.tokens).result === 'exact-ambiguous') {
        finishLine()
        return
      }
      // Reject the keystroke instead of clearing a long line; count the slip.
      setShake((s) => s + 1)
      setMistakesHere((n) => n + 1)
      setTotalMistakes((n) => n + 1)
      return
    }
    window.clearTimeout(ambiguous.current)
    ambiguous.current = undefined
    setValue(v)
    setPreview(m.preview)
    if (m.result === 'exact') finishLine()
    else if (m.result === 'exact-ambiguous') ambiguous.current = window.setTimeout(finishLine, AMBIGUOUS_WAIT_MS)
  }

  if (clock.finished) {
    const perfect = results.filter((r) => r.ok)
    return (
      <Summary
        mode="lyrics"
        correct={perfect.length}
        total={results.length}
        avgMs={results.length ? results.reduce((a, r) => a + r.ms, 0) / results.length : 0}
        elapsed={clock.elapsed}
        bestCombo={combo.best}
        banner={
          <p className="text-center text-sm text-stone-500">
            {results.length} baris dibaca, {perfect.length} tanpa salah, {totalMistakes} salah ketik.
          </p>
        }
        tricky={[]}
        onAgain={() => navigate(0)}
      />
    )
  }

  // Hint: after two slips at the same spot, show the romaji of the next part.
  const nextToken = (() => {
    let consumed = 0
    for (const t of current.tokens) {
      const r = t.options[0]
      if (value.length < consumed + r.length) return t
      consumed += r.length
    }
    return undefined
  })()

  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col px-4 pt-4 pb-4" onClick={() => inputRef.current?.focus()}>
      <SessionHeader
        onEnd={clock.finish}
        correct={results.filter((r) => r.ok).length}
        wrong={totalMistakes}
        elapsed={clock.elapsed}
        durationSec={0}
        combo={combo.combo}
        milestone={combo.milestone}
      />

      <div className="mt-3 flex items-center justify-between gap-2 text-sm text-stone-500">
        <Link to={`/songs/${songId}`} className="hover:underline">
          ← Kembali ke lagu
        </Link>
        <span>
          Baris {idx + 1} / {lines.length}
        </span>
        <Segmented
          value={showFurigana ? 'on' : 'off'}
          onChange={(v) => setShowFurigana(v === 'on')}
          options={[
            { value: 'on', label: 'Furigana' },
            { value: 'off', label: 'Tanpa' },
          ]}
        />
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-5 py-6 text-center">
        {idx > 0 && <p className="font-jp text-base text-stone-400">{lines[idx - 1].line.text}</p>}
        <div key={`${idx}-${shake}`} className={cx('font-jp text-3xl leading-[2.2] sm:text-4xl', shake > 0 && 'animate-shake')}>
          {current.line.tokens.map((t, i) => (
            <Furigana key={i} surface={t.surface} reading={t.reading} show={showFurigana && hasKanji(t.surface)} />
          ))}
        </div>
        <div className="font-jp min-h-8 text-xl text-emerald-700 dark:text-emerald-400">{preview}</div>
        <input
          ref={inputRef}
          autoFocus
          value={value}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              setRevealed(true)
            }
          }}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label="Ketik bacaan baris ini dalam romaji"
          placeholder="ketik bacaan baris ini…"
          className="w-full max-w-xl rounded-2xl border-2 border-stone-300 bg-white px-4 py-3 text-center text-xl tracking-wide outline-none focus:border-stone-500 dark:border-stone-700 dark:bg-stone-900"
        />
        <div className="min-h-6 text-sm">
          {revealed ? (
            <span className="text-shu-600">{tokensRomaji(current.tokens)}</span>
          ) : mistakesHere >= 2 && nextToken ? (
            <span className="text-amber-700 dark:text-amber-400">
              Petunjuk: berikutnya <span className="font-jp">{nextToken.kana}</span> = {nextToken.options[0]}
            </span>
          ) : null}
        </div>
        {idx + 1 < lines.length && <p className="font-jp text-base text-stone-400">{lines[idx + 1].line.text}</p>}
        <p className="text-xs text-stone-400">
          Ketik bacaan seluruh baris dalam romaji (は partikel = "wa"). Huruf yang salah tidak akan masuk. Esc = lihat romaji.
        </p>
      </div>
    </div>
  )
}
