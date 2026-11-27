import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { db, type AppSettings, type VocabItem } from '../../db/schema'
import { useSettings } from '../../hooks'
import { speak, ttsSupported, useJapaneseVoices } from '../../lib/tts'
import { State } from '../../srs/scheduler'
import { Furigana } from '../../components/Furigana'
import { Button, Card, cx } from '../../components/ui'
import { SessionHeader, Summary, useCombo, useSessionClock } from '../kana/session'

const SESSION_SEC = 180

/** First sense only, so answer options stay short and comparable. */
const shortMeaning = (m: string) => m.split(/;|\(\+する/)[0].trim()

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Listening practice with words you have already started: hear the word, pick its meaning. Does not affect SRS scheduling. */
export function ListenDrillPage() {
  const settings = useSettings()
  const [pool, setPool] = useState<VocabItem[] | null>(null)

  useEffect(() => {
    void (async () => {
      const started = new Set((await db.cards.toArray()).filter((c) => c.state !== State.New).map((c) => c.itemId))
      setPool((await db.vocab.toArray()).filter((v) => started.has(v.id)))
    })()
  }, [])

  if (!settings || !pool) return null
  if (pool.length < 4) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-4">
        <Card className="space-y-3">
          <p>Latihan dengar butuh minimal 4 kata yang sudah pernah kamu review. Kerjakan review kosakata dulu, ya!</p>
          <Link to="/deck">
            <Button>Ke Kosakata</Button>
          </Link>
        </Card>
      </div>
    )
  }
  return <ListenSession settings={settings} pool={pool} />
}

function ListenSession({ settings, pool }: { settings: AppSettings; pool: VocabItem[] }) {
  const navigate = useNavigate()
  const { voices, loaded } = useJapaneseVoices()
  const clock = useSessionClock(SESSION_SEC, { countKanaTime: false })
  const combo = useCombo()
  const recent = useRef<string[]>([])
  const [results, setResults] = useState<{ id: string; ok: boolean; ms: number }[]>([])
  const [shownAt, setShownAt] = useState(() => performance.now())

  const pick = useCallback(() => {
    const candidates = pool.filter((v) => !recent.current.includes(v.id))
    const w = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0]
    recent.current = [...recent.current, w.id].slice(-Math.min(8, pool.length - 1))
    return w
  }, [pool])

  const [current, setCurrent] = useState<VocabItem>(() => pick())
  const [picked, setPicked] = useState<string | null>(null)

  const options = useMemo(() => {
    const answer = shortMeaning(current.meaning)
    const seen = new Set([answer])
    const others: string[] = []
    for (const v of shuffle(pool)) {
      const m = shortMeaning(v.meaning)
      if (seen.has(m)) continue
      seen.add(m)
      others.push(m)
      if (others.length === 3) break
    }
    return shuffle([answer, ...others])
  }, [current, pool])

  const play = useCallback(() => speak(current.reading, { voiceURI: settings.ttsVoiceURI, rate: settings.ttsRate }), [current, settings])

  useEffect(() => {
    const t = window.setTimeout(play, 150)
    return () => window.clearTimeout(t)
  }, [play])

  const next = useCallback(() => {
    setPicked(null)
    setCurrent(pick())
    setShownAt(performance.now())
  }, [pick])

  const choose = useCallback(
    (opt: string) => {
      if (picked) return
      clock.markActivity()
      const ok = opt === shortMeaning(current.meaning)
      setPicked(opt)
      setResults((r) => [...r, { id: current.id, ok, ms: performance.now() - shownAt }])
      combo.hit(ok)
      if (ok) window.setTimeout(next, 900)
    },
    [picked, current, shownAt, clock, combo, next],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (picked && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        next()
        return
      }
      const n = Number(e.key)
      if (n >= 1 && n <= options.length) choose(options[n - 1])
      else if (e.key.toLowerCase() === 'r' || e.key === ' ') {
        e.preventDefault()
        play()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [picked, options, choose, play, next])

  if (clock.finished) {
    const correct = results.filter((r) => r.ok)
    const missed = [...new Set(results.filter((r) => !r.ok).map((r) => r.id))]
    const byId = new Map(pool.map((v) => [v.id, v]))
    return (
      <Summary
        mode="vocabListen"
        correct={correct.length}
        total={results.length}
        avgMs={correct.length ? correct.reduce((a, r) => a + r.ms, 0) / correct.length : 0}
        elapsed={clock.elapsed}
        bestCombo={combo.best}
        trickyTitle="Kata yang perlu didengar lagi"
        tricky={missed.slice(0, 10).map((id) => ({ label: byId.get(id)!.word, sub: shortMeaning(byId.get(id)!.meaning) }))}
        onAgain={() => navigate(0)}
      />
    )
  }

  const correctCount = results.filter((r) => r.ok).length
  const noVoice = !ttsSupported() || (loaded && voices.length === 0)

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 pt-4 pb-4">
      <SessionHeader
        onEnd={clock.finish}
        correct={correctCount}
        wrong={results.length - correctCount}
        elapsed={clock.elapsed}
        durationSec={SESSION_SEC}
        combo={combo.combo}
        milestone={combo.milestone}
      />
      <div className="flex flex-1 flex-col items-center justify-center gap-5 py-6 text-center">
        {noVoice && (
          <Card className="w-full border-amber-300 bg-amber-50 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            Suara bahasa Jepang belum terpasang. Lihat caranya di <Link to="/settings" className="font-semibold underline">Pengaturan</Link>.
          </Card>
        )}
        <button
          type="button"
          onClick={play}
          className="flex size-28 items-center justify-center rounded-full bg-shu-600 text-5xl text-white shadow-lg transition-transform active:scale-95"
          aria-label="Putar ulang"
        >
          🔊
        </button>
        <div className="font-jp min-h-16 text-4xl leading-[1.8]">
          {picked ? <Furigana surface={current.word} reading={current.reading} /> : <span className="text-stone-300 dark:text-stone-700">？</span>}
        </div>
        <div className="grid w-full gap-2">
          {options.map((opt, i) => {
            const isAnswer = opt === shortMeaning(current.meaning)
            const state = picked ? (isAnswer ? 'answer' : opt === picked ? 'wrong' : 'idle') : 'idle'
            return (
              <button
                key={opt}
                type="button"
                onClick={() => choose(opt)}
                className={cx(
                  'flex items-center gap-3 rounded-xl border-2 px-4 py-3 text-left transition-colors',
                  state === 'answer' && 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40',
                  state === 'wrong' && 'animate-shake border-shu-500 bg-shu-50 dark:bg-shu-700/20',
                  state === 'idle' && 'border-stone-200 bg-white hover:border-stone-400 dark:border-stone-700 dark:bg-stone-900',
                )}
              >
                <span className="text-xs text-stone-400">{i + 1}</span>
                <span>{opt}</span>
              </button>
            )
          })}
        </div>
        {picked && picked !== shortMeaning(current.meaning) && (
          <Button variant="secondary" onClick={next}>
            Lanjut (Enter) →
          </Button>
        )}
        <p className="text-xs text-stone-400">
          {picked ? 'Enter = lanjut' : 'Dengarkan, lalu pilih artinya (1–4) · R = putar ulang'} · latihan bebas, tidak mengubah jadwal review
        </p>
      </div>
    </div>
  )
}
