import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { GROUP_BY_ID, KANA_BY_ID, KANA_GROUPS, type KanaItem } from '../../data/kana'
import { addToDaily, loadKanaStats, loadWordStats, saveKanaStat, updateSettings } from '../../db/repo'
import type { AppSettings, KanaStat, WordStat } from '../../db/schema'
import { useSettings } from '../../hooks'
import { dayKey } from '../../lib/day'
import { AMBIGUOUS_WAIT_MS, matchRomaji } from '../../lib/kanaMatch'
import { currentGroup, nextUnlockCount, pickNext, recordAttempt, unlockedGroups } from '../../lib/kanaProgress'
import { speak, ttsSupported, useJapaneseVoices } from '../../lib/tts'
import { MnemonicCard } from '../../components/MnemonicCard'
import { Card, cx } from '../../components/ui'
import type { DrillMode, ScriptFilter } from './KanaPage'
import { SessionHeader, Summary, UnlockBanner, useCombo, useSessionClock } from './session'
import { WordSession } from './WordSession'

/** A missed kana comes back after this many other prompts. */
const REQUEUE_AFTER = 3

interface SessionResult {
  id: string
  ok: boolean
  ms: number
}

const targetMsFor = (item: KanaItem) => GROUP_BY_ID.get(item.groupId)!.targetMs

function buildPool(settings: AppSettings, script: ScriptFilter): KanaItem[] {
  return unlockedGroups(settings)
    .filter((g) => script === 'all' || g.script === script)
    .flatMap((g) => g.items)
}

export function KanaDrillPage() {
  const settings = useSettings()
  const [params] = useSearchParams()
  const rawMode = params.get('mode')
  const mode: DrillMode = rawMode === 'listen' || rawMode === 'words' ? rawMode : 'typing'
  const script = (params.get('script') ?? 'all') as ScriptFilter
  const durationSec = Number(params.get('sec') ?? 300)

  const [kanaStats, setKanaStats] = useState<Map<string, KanaStat> | null>(null)
  const [wordStats, setWordStats] = useState<Map<string, WordStat> | null>(null)
  useEffect(() => {
    void loadKanaStats().then(setKanaStats)
    void loadWordStats().then(setWordStats)
  }, [])

  if (!settings || !kanaStats || !wordStats) return null
  if (mode === 'words') return <WordSession settings={settings} initialStats={wordStats} durationSec={durationSec} />
  return <KanaSession settings={settings} initialStats={kanaStats} mode={mode} script={script} durationSec={durationSec} />
}

function KanaSession({
  settings,
  initialStats,
  mode,
  script,
  durationSec,
}: {
  settings: AppSettings
  initialStats: Map<string, KanaStat>
  mode: 'typing' | 'listen'
  script: ScriptFilter
  durationSec: number
}) {
  const navigate = useNavigate()
  const statsRef = useRef(initialStats)
  const settingsRef = useRef(settings)
  useEffect(() => {
    settingsRef.current = { ...settings, kanaUnlocked: Math.max(settings.kanaUnlocked, settingsRef.current.kanaUnlocked) }
  }, [settings])

  const [initialPool] = useState(() => buildPool(settings, script))
  const poolRef = useRef<KanaItem[]>(initialPool)
  const [newestGroupId] = useState(() => currentGroup(settings).id)
  const recentRef = useRef<string[]>([])
  const requeueRef = useRef<{ id: string; wait: number }[]>([])

  const choose = useCallback(
    (currentPool: KanaItem[]): KanaItem => {
      const queue = requeueRef.current
      queue.forEach((q) => q.wait--)
      const dueIdx = queue.findIndex((q) => q.wait <= 0)
      let next: KanaItem | undefined
      if (dueIdx >= 0) {
        const [due] = queue.splice(dueIdx, 1)
        next = currentPool.find((i) => i.id === due.id)
      }
      next ??= pickNext(currentPool, statsRef.current, { recent: recentRef.current, newestGroupId, mode, targetMsFor })
      recentRef.current = [...recentRef.current, next.id].slice(-5)
      return next
    },
    [mode, newestGroupId],
  )

  const [current, setCurrent] = useState<KanaItem>(() => choose(initialPool))
  const [shownAt, setShownAt] = useState(() => performance.now())
  const [isNew, setIsNew] = useState(() => !initialStats.get(current.id)?.typing.length)
  const [results, setResults] = useState<SessionResult[]>([])
  const [unlockedMsg, setUnlockedMsg] = useState<string | null>(null)
  const clock = useSessionClock(durationSec)
  const combo = useCombo()

  const record = useCallback(
    (item: KanaItem, ok: boolean, ms: number) => {
      const now = Date.now()
      const updated = recordAttempt(statsRef.current.get(item.id), item.id, mode, ok, ms, now)
      statsRef.current.set(item.id, updated)
      void saveKanaStat(updated)
      void addToDaily({ kanaAttempts: 1, kanaCorrect: ok ? 1 : 0 }, dayKey(now))
      setResults((r) => [...r, { id: item.id, ok, ms }])
      combo.hit(ok)
      if (!ok) requeueRef.current.push({ id: item.id, wait: REQUEUE_AFTER })

      // Unlock the next group as soon as the current one is mastered (typing mode only).
      if (mode === 'typing') {
        const s = settingsRef.current
        const nextCount = nextUnlockCount(s, statsRef.current)
        if (nextCount > s.kanaUnlocked) {
          const group = KANA_GROUPS[nextCount - 1]
          void updateSettings({ kanaUnlocked: nextCount })
          settingsRef.current = { ...s, kanaUnlocked: nextCount }
          setUnlockedMsg(`Grup baru terbuka: ${group.label}`)
          if (script === 'all' || script === group.script) poolRef.current = buildPool(settingsRef.current, script)
        }
      }
    },
    [mode, script, combo],
  )

  const advance = useCallback(() => {
    const next = choose(poolRef.current)
    setCurrent(next)
    setIsNew(!statsRef.current.get(next.id)?.typing.length)
    setShownAt(performance.now())
  }, [choose])

  if (clock.finished) {
    const correct = results.filter((r) => r.ok)
    const byId = new Map<string, { wrong: number; ms: number[] }>()
    for (const r of results) {
      const e = byId.get(r.id) ?? { wrong: 0, ms: [] }
      if (r.ok) e.ms.push(r.ms)
      else e.wrong++
      byId.set(r.id, e)
    }
    const tricky = [...byId.entries()]
      .map(([id, e]) => ({ id, wrong: e.wrong, avg: e.ms.length ? e.ms.reduce((a, b) => a + b, 0) / e.ms.length : 10_000 }))
      // Only kana that were missed or slower than their mastery target.
      .filter((t) => t.wrong > 0 || t.avg > targetMsFor(KANA_BY_ID.get(t.id)!))
      .sort((a, b) => b.wrong - a.wrong || b.avg - a.avg)
      .slice(0, 8)
      .map((t) => ({ label: t.id, sub: t.wrong > 0 ? `${t.wrong}× salah` : `${(t.avg / 1000).toFixed(1).replace('.', ',')} dtk` }))
    return (
      <Summary
        mode={mode}
        correct={correct.length}
        total={results.length}
        avgMs={correct.length ? correct.reduce((a, r) => a + r.ms, 0) / correct.length : 0}
        elapsed={clock.elapsed}
        bestCombo={combo.best}
        banner={<UnlockBanner message={unlockedMsg} />}
        tricky={tricky}
        onAgain={() => navigate(0)}
      />
    )
  }

  const correctCount = results.filter((r) => r.ok).length

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <SessionHeader
        onEnd={clock.finish}
        correct={correctCount}
        wrong={results.length - correctCount}
        elapsed={clock.elapsed}
        durationSec={durationSec}
        combo={combo.combo}
        milestone={combo.milestone}
        banner={<UnlockBanner message={unlockedMsg} />}
      />
      {mode === 'typing' ? (
        <TypingPrompt
          item={current}
          shownAt={shownAt}
          isNew={isNew}
          settings={settings}
          onActivity={clock.markActivity}
          onFirstAttempt={record}
          onDone={advance}
        />
      ) : (
        <ListenPrompt
          key={`${current.id}-${shownAt}`}
          item={current}
          pool={poolRef.current}
          shownAt={shownAt}
          settings={settings}
          onActivity={clock.markActivity}
          onFirstAttempt={record}
          onDone={advance}
        />
      )}
    </div>
  )
}

interface PromptProps {
  item: KanaItem
  shownAt: number
  settings: AppSettings
  onActivity: () => void
  onFirstAttempt: (item: KanaItem, ok: boolean, ms: number) => void
  onDone: () => void
}

function TypingPrompt({ item, shownAt, isNew, settings, onActivity, onFirstAttempt, onDone }: PromptProps & { isNew: boolean }) {
  const [value, setValue] = useState('')
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const [missed, setMissed] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const ambiguousTimer = useRef<number | undefined>(undefined)
  const recorded = useRef(false)
  const lastMatch = useRef<string>('')
  /** Keystrokes typed after an ambiguous answer ("n" then "k…") that belong to the next kana. */
  const carry = useRef('')
  const say = (text: string) => speak(text, { voiceURI: settings.ttsVoiceURI, rate: settings.ttsRate })

  // One persistent input for the whole session (remounting would close a phone keyboard and lose focus).
  useEffect(() => {
    inputRef.current?.focus()
    return () => window.clearTimeout(ambiguousTimer.current)
  }, [])

  const succeed = (carryOver = '') => {
    window.clearTimeout(ambiguousTimer.current)
    if (!recorded.current) {
      recorded.current = true
      onFirstAttempt(item, true, performance.now() - shownAt)
    }
    carry.current = carryOver
    if (missed) {
      // Show the green confirmation briefly after a correction.
      setStatus('correct')
      window.setTimeout(onDone, 250)
    } else {
      onDone()
    }
  }

  const fail = () => {
    if (!recorded.current) {
      recorded.current = true
      onFirstAttempt(item, false, performance.now() - shownAt)
    }
    setMissed(true)
    setStatus('wrong')
    setValue('')
    if (settings.autoSpeak) say(item.kana)
  }

  const evaluate = (v: string) => {
    window.clearTimeout(ambiguousTimer.current)
    setValue(v)
    const m = matchRomaji(v, item.romaji)
    if (m === 'exact') succeed()
    else if (m === 'exact-ambiguous') {
      lastMatch.current = v
      ambiguousTimer.current = window.setTimeout(() => succeed(), AMBIGUOUS_WAIT_MS)
    } else if (m === 'wrong') {
      // "n" + next letter: the "n" was a complete answer, the rest starts the next kana.
      const prev = lastMatch.current
      if (prev && v.startsWith(prev) && matchRomaji(prev, item.romaji) === 'exact-ambiguous') {
        succeed(v.slice(prev.length))
      } else {
        // After a mistake the user must type the correct romaji to continue (builds the right reflex).
        fail()
      }
    }
    if (m !== 'exact-ambiguous') lastMatch.current = ''
  }

  // Reset for each new prompt and replay any carried-over keystrokes.
  useEffect(() => {
    recorded.current = false
    lastMatch.current = ''
    setMissed(false)
    setStatus('idle')
    const c = carry.current
    carry.current = ''
    if (c) evaluate(c)
    else setValue('')
    if (isNew && settings.autoSpeak) say(item.kana)
    inputRef.current?.focus()
  }, [shownAt]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleChange = (raw: string) => {
    if (status === 'correct') return
    onActivity()
    evaluate(raw.toLowerCase().replace(/[^a-z]/g, ''))
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const m = matchRomaji(value, item.romaji)
      if (m === 'exact' || m === 'exact-ambiguous') succeed()
      else if (value) fail()
    } else if (e.key === 'Escape' || e.key === '?') {
      // Give up: show the answer.
      e.preventDefault()
      if (status !== 'wrong') fail()
    }
  }

  const showAnswer = missed || isNew

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 py-6">
      <div
        key={shownAt}
        className={cx(
          'font-jp animate-pop text-[7rem] leading-none font-medium select-none sm:text-[9rem]',
          status === 'correct' && 'text-emerald-600',
          status === 'wrong' && 'text-shu-600',
        )}
      >
        <span key={missed ? 'missed' : 'ok'} className={cx('inline-block', missed && 'animate-shake')}>
          {item.kana}
        </span>
      </div>
      <div className="h-6 text-center text-lg">
        {showAnswer && (
          <span className={cx(missed ? 'font-semibold text-shu-600' : 'text-stone-500')}>
            {isNew && !missed && <span className="mr-1 text-xs tracking-wide uppercase">baru:</span>}
            {item.romaji[0]}
            {item.romaji.length > 1 && <span className="ml-2 text-sm text-stone-400">(atau {item.romaji.slice(1).join(', ')})</span>}
          </span>
        )}
      </div>
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => window.setTimeout(() => inputRef.current?.focus(), 50)}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        inputMode="email"
        enterKeyHint="next"
        aria-label="Ketik romaji"
        placeholder="ketik romaji…"
        className={cx(
          'w-full max-w-xs rounded-2xl border-2 bg-white px-4 py-3 text-center text-2xl tracking-wider outline-none dark:bg-stone-900',
          status === 'wrong' ? 'border-shu-500' : status === 'correct' ? 'border-emerald-500' : 'border-stone-300 focus:border-stone-500 dark:border-stone-700',
        )}
      />
      <div className="min-h-24 w-full max-w-md">
        {showAnswer && <MnemonicCard kana={item.kana} voiceURI={settings.ttsVoiceURI} rate={settings.ttsRate} className="animate-pop" />}
      </div>
      <p className="text-center text-xs text-stone-400">
        Langsung lanjut saat benar · Esc = lihat jawaban · salah? ketik ulang yang benar
      </p>
    </div>
  )
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function ListenPrompt({ item, pool, shownAt, settings, onActivity, onFirstAttempt, onDone }: PromptProps & { pool: KanaItem[] }) {
  const { voices, loaded } = useJapaneseVoices()
  const [picked, setPicked] = useState<string | null>(null)
  const recorded = useRef(false)

  const options = useMemo(() => {
    // Distractors from the same script, excluding kana that sound identical (じ/ぢ, ず/づ).
    const sameScript = pool.filter((i) => i.script === item.script && i.romaji[0] !== item.romaji[0])
    const others = shuffle(sameScript).slice(0, 3)
    return shuffle([item, ...others])
  }, [item, pool])

  const play = useCallback(() => {
    speak(item.kana, { voiceURI: settings.ttsVoiceURI, rate: settings.ttsRate })
  }, [item, settings.ttsVoiceURI, settings.ttsRate])

  // Listening mode always plays audio: it's the whole exercise.
  useEffect(() => {
    const t = window.setTimeout(play, 150)
    return () => window.clearTimeout(t)
  }, [play])

  const ok = picked === item.id

  const choose = useCallback(
    (opt: KanaItem) => {
      if (picked) return
      onActivity()
      const correct = opt.id === item.id
      if (!recorded.current) {
        recorded.current = true
        onFirstAttempt(item, correct, performance.now() - shownAt)
      }
      setPicked(opt.id)
      if (correct) window.setTimeout(onDone, 350)
    },
    [picked, item, shownAt, onActivity, onFirstAttempt, onDone],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (picked && !ok && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        onDone()
        return
      }
      const n = Number(e.key)
      if (n >= 1 && n <= options.length) choose(options[n - 1])
      else if (e.key === ' ' || e.key.toLowerCase() === 'r') {
        e.preventDefault()
        play()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [options, choose, play, picked, ok, onDone])

  const noVoice = !ttsSupported() || (loaded && voices.length === 0)

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 py-6">
      {noVoice && (
        <Card className="w-full border-amber-300 bg-amber-50 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          Suara bahasa Jepang tidak ditemukan di perangkat ini. Lihat cara memasangnya di{' '}
          <Link to="/settings" className="font-semibold underline">
            Pengaturan
          </Link>
          .
        </Card>
      )}
      <button
        type="button"
        onClick={play}
        className="flex size-28 items-center justify-center rounded-full bg-shu-600 text-5xl text-white shadow-lg transition-transform active:scale-95"
        aria-label="Putar ulang suara"
      >
        🔊
      </button>
      <p className="text-xs text-stone-400">Klik untuk putar ulang (R) · pilih dengan tombol 1–4</p>
      <div className="grid w-full max-w-sm grid-cols-2 gap-3">
        {options.map((opt, i) => {
          const isAnswer = opt.id === item.id
          const state = picked ? (isAnswer ? 'answer' : opt.id === picked ? 'wrong' : 'idle') : 'idle'
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => choose(opt)}
              className={cx(
                'relative flex flex-col items-center rounded-2xl border-2 py-4 transition-colors',
                state === 'answer' && 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40',
                state === 'wrong' && 'animate-shake border-shu-500 bg-shu-50 dark:bg-shu-700/20',
                state === 'idle' && 'border-stone-200 bg-white hover:border-stone-400 dark:border-stone-700 dark:bg-stone-900',
              )}
            >
              <span className="absolute top-1.5 left-2.5 text-xs text-stone-400">{i + 1}</span>
              <span className="font-jp text-4xl">{opt.kana}</span>
              {picked && <span className="mt-1 text-xs text-stone-500">{opt.romaji[0]}</span>}
            </button>
          )
        })}
      </div>
      {picked && !ok && (
        <div className="w-full max-w-md space-y-2">
          <MnemonicCard kana={item.kana} voiceURI={settings.ttsVoiceURI} rate={settings.ttsRate} showKana className="animate-pop" />
          <p className="text-center text-xs text-stone-400">Tekan Enter atau klik di sini untuk lanjut</p>
          <button type="button" onClick={onDone} className="w-full rounded-xl bg-stone-200 py-2 text-sm font-semibold dark:bg-stone-800">
            Lanjut →
          </button>
        </div>
      )}
    </div>
  )
}
