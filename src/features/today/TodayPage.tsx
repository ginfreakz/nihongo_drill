import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { HIRAGANA_GROUP_COUNT, KANA_GROUPS } from '../../data/kana'
import { addToDaily } from '../../db/repo'
import type { AppSettings, DailyLog } from '../../db/schema'
import { useAllDaily, useDaily, useReviewCounts, useSettings, useToday } from '../../hooks'
import { newRemainingToday } from '../../srs/vocab'
import { newKanjiRemainingToday } from '../../srs/kanji'
import { diffDays, formatDayLong, formatDuration } from '../../lib/day'
import { currentGroup, isHiraganaDone, kanaGoalMinutes } from '../../lib/kanaProgress'
import { currentStreak, isActiveDay } from '../../lib/streak'
import { speak } from '../../lib/tts'
import { displayRomaji } from '../../lib/wordMatch'
import { availableWords, wordOfTheDay } from '../../lib/wordProgress'
import { Button, Card, CheckCircle, ProgressBar } from '../../components/ui'
import { Heatmap } from './Heatmap'
import { JlptCard } from './JlptCard'
import { nextGrammarPoint, useGrammarProgress } from '../grammar/GrammarPage'

const CURE_DOLLY_URL = 'https://www.youtube.com/results?search_query=cure+dolly+organic+japanese'
const ROUTINE_URL = 'https://learnjapanese.moe/routine/'

function tasksDone(log: DailyLog | undefined, s: AppSettings, kanaGoalSec: number) {
  if (!log) return { done: 0, total: 3 }
  const done = [
    log.kanaSeconds >= kanaGoalSec,
    log.grammarVideos >= s.grammarGoal,
    log.immersionMinutes >= s.immersionGoal,
  ].filter(Boolean).length
  return { done, total: 3 }
}

export function TodayPage() {
  const settings = useSettings()
  const today = useToday()
  const log = useDaily(today)
  const allDaily = useAllDaily()
  const navigate = useNavigate()
  const [revealWord, setRevealWord] = useState(false)
  const grammarProgress = useGrammarProgress()
  const reviewCounts = useReviewCounts(settings ? newRemainingToday(settings, log) : 0, settings ? newKanjiRemainingToday(settings, log) : 0)

  if (!settings || !allDaily) return null

  const reviewTodo = reviewCounts ? reviewCounts.due + reviewCounts.fresh + reviewCounts.freshKanji : 0
  const nextGrammar = grammarProgress ? nextGrammarPoint(grammarProgress) : undefined
  const words = availableWords(settings)
  const todayWord = wordOfTheDay(words, today)

  const dayNumber = diffDays(settings.startDate, today) + 1
  const kanaGoalSec = kanaGoalMinutes(settings, today) * 60
  const kanaRemaining = Math.max(0, kanaGoalSec - log.kanaSeconds)
  const streak = currentStreak(allDaily, today)
  const { done, total } = tasksDone(log, settings, kanaGoalSec)
  const group = currentGroup(settings)
  const hiraganaDone = isHiraganaDone(settings)
  const daysSinceBackup = settings.lastBackupAt ? Math.floor((Date.now() - settings.lastBackupAt) / 86_400_000) : null
  const showBackupReminder = dayNumber >= 3 && (daysSinceBackup === null || daysSinceBackup >= 7)

  const levelOf = (l: DailyLog | undefined) => {
    if (!isActiveDay(l)) return 0
    const t = tasksDone(l, settings, kanaGoalSec)
    return t.done >= t.total ? 3 : t.done >= 1 ? 2 : 1
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between pt-2">
        <div>
          <p className="text-sm text-stone-500">{formatDayLong(today)}</p>
          <h1 className="text-2xl font-bold">Hari ke-{dayNumber}</h1>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold">
            {streak} <span aria-hidden>🔥</span>
          </div>
          <p className="text-xs text-stone-500">hari beruntun</p>
        </div>
      </div>

      {done === total && reviewTodo === 0 && (
        <Card className="border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40">
          <p className="font-semibold text-emerald-800 dark:text-emerald-300">
            お疲れさま！ Semua target hari ini selesai. Sampai besok 👋
          </p>
        </Card>
      )}

      {/* Kana drill */}
      <Card>
        <div className="flex items-start gap-3">
          <CheckCircle done={log.kanaSeconds >= kanaGoalSec} />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold">Latihan kana</h2>
              <span className="text-sm tabular-nums text-stone-500">
                {formatDuration(Math.min(log.kanaSeconds, kanaGoalSec))} / {formatDuration(kanaGoalSec)}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-stone-500">
              Sedang dipelajari: <span className="font-jp font-medium text-stone-700 dark:text-stone-300">{group.label}</span>
              {' · '}
              {log.kanaAttempts > 0
                ? `${log.kanaAttempts} jawaban, akurasi ${Math.round((log.kanaCorrect / log.kanaAttempts) * 100)}%`
                : 'belum mulai'}
            </p>
            <ProgressBar value={log.kanaSeconds} max={kanaGoalSec} className="mt-3" />
            <div className="mt-3 flex gap-2">
              <Button
                onClick={() => navigate(`/kana/drill?mode=typing&sec=${kanaRemaining > 0 ? Math.max(60, kanaRemaining) : 120}`)}
              >
                {kanaRemaining > 0 ? (log.kanaSeconds > 0 ? 'Lanjutkan' : 'Mulai') : 'Latihan lagi'}
              </Button>
              <Link to="/kana" className="self-center text-sm text-stone-500 underline-offset-2 hover:underline">
                Tabel & opsi
              </Link>
            </div>
          </div>
        </div>
      </Card>

      {/* Anime words */}
      <Card>
        <div className="flex items-start gap-3">
          <span aria-hidden className="flex size-6 shrink-0 items-center justify-center text-lg">
            🎌
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold">Kata anime</h2>
              <span className="text-sm text-stone-500">{words.length} kata bisa kamu baca</span>
            </div>
            {todayWord ? (
              <>
                <p className="mt-0.5 text-sm text-stone-500">Kata hari ini. Bisa baca? Klik untuk cek.</p>
                <button
                  type="button"
                  onClick={() => {
                    setRevealWord(true)
                    speak(todayWord.kana, { voiceURI: settings.ttsVoiceURI, rate: settings.ttsRate })
                  }}
                  className="mt-2 flex w-full flex-wrap items-baseline gap-x-3 gap-y-1 rounded-xl bg-stone-100 px-4 py-3 text-left hover:bg-stone-200 dark:bg-stone-800/60 dark:hover:bg-stone-800"
                >
                  <span className="font-jp text-3xl font-medium">{todayWord.kana}</span>
                  {revealWord ? (
                    <span className="animate-pop text-sm">
                      <span className="text-stone-500">{displayRomaji(todayWord.kana)}</span>
                      <span className="text-stone-700 dark:text-stone-300"> = {todayWord.meaning}</span>
                    </span>
                  ) : (
                    <span className="text-sm text-stone-400">? ? ?</span>
                  )}
                </button>
                <div className="mt-3">
                  <Button variant="secondary" onClick={() => navigate('/kana/drill?mode=words&sec=180')}>
                    Latih baca kata (3 mnt)
                  </Button>
                </div>
              </>
            ) : (
              <p className="mt-0.5 text-sm text-stone-500">Kuasai beberapa huruf dulu, nanti kata-kata anime mulai muncul di sini.</p>
            )}
          </div>
        </div>
      </Card>

      {/* Vocabulary SRS */}
      <Card className={reviewCounts && reviewCounts.total === 0 ? 'border-dashed' : undefined}>
        <div className="flex items-start gap-3">
          <CheckCircle done={!!reviewCounts && reviewCounts.total > 0 && reviewTodo === 0} />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold">Review kosakata & kanji</h2>
              {reviewCounts && reviewCounts.total > 0 && (
                <span className="text-sm tabular-nums text-stone-500">
                  {reviewCounts.due} jatuh tempo · {reviewCounts.fresh} kata baru{reviewCounts.freshKanji ? ` · ${reviewCounts.freshKanji} kanji baru` : ''}
                </span>
              )}
            </div>
            {!reviewCounts || reviewCounts.total === 0 ? (
              <p className="mt-0.5 text-sm text-stone-500">
                Deck masih kosong. Mulai kosakata N5 di kartu "Menuju N3" di bawah, atau tambahkan kata dari{' '}
                <Link to="/songs" className="text-shu-600 hover:underline">🎵 Lagu Saya</Link>.
              </p>
            ) : (
              <p className="mt-0.5 text-sm text-stone-500">
                {log.reviews > 0 ? `${log.reviews} kartu sudah di-review hari ini. ` : ''}
                {reviewTodo === 0
                  ? 'Semua beres untuk hari ini 👍'
                  : reviewCounts.due > 0
                    ? 'Ada kata yang waktunya diulang. Review dulu sebelum lupa!'
                    : `${reviewCounts.fresh + reviewCounts.freshKanji} kartu baru menunggu hari ini.`}
              </p>
            )}
            {!hiraganaDone && (
              <>
                <ProgressBar value={Math.min(settings.kanaUnlocked - 1, HIRAGANA_GROUP_COUNT)} max={HIRAGANA_GROUP_COUNT} className="mt-3" />
                <p className="mt-1 text-xs text-stone-500">
                  {Math.min(settings.kanaUnlocked - 1, HIRAGANA_GROUP_COUNT)} / {HIRAGANA_GROUP_COUNT} grup hiragana dikuasai · saran routine: mulai
                  kosakata setelah hiragana lancar
                </p>
              </>
            )}
            {reviewCounts && reviewCounts.total > 0 && (
              <div className="mt-3 flex gap-2">
                <Button onClick={() => navigate('/review')} disabled={reviewTodo === 0}>
                  Mulai review ({reviewTodo})
                </Button>
                <Link to="/deck" className="self-center text-sm text-stone-500 underline-offset-2 hover:underline">
                  Lihat deck
                </Link>
              </div>
            )}
          </div>
        </div>
      </Card>

      <JlptCard settings={settings} today={today} />

      {/* Grammar */}
      <Card>
        <div className="flex items-start gap-3">
          <CheckCircle done={log.grammarVideos >= settings.grammarGoal} />
          <div className="flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold">Grammar</h2>
              <span className="text-sm tabular-nums text-stone-500">
                {log.grammarVideos} / {settings.grammarGoal} video / poin
              </span>
            </div>
            <p className="mt-0.5 text-sm text-stone-500">
              Tonton video Cure Dolly (Organic Japanese) dan buat catatan, atau pelajari poin dari daftar grammar.
              {dayNumber < 3 && ' Di routine, grammar mulai hari ke-3, tapi boleh mulai lebih awal.'}
            </p>
            {nextGrammar && (
              <Link to="/grammar" className="mt-2 block rounded-xl bg-stone-100 px-3 py-2 text-sm hover:bg-stone-200 dark:bg-stone-800/60 dark:hover:bg-stone-800">
                Poin berikutnya: <span className="font-jp font-semibold">{nextGrammar.pattern}</span> ({nextGrammar.level}) = {nextGrammar.meaning} →
              </Link>
            )}
            <div className="mt-3 flex items-center gap-2">
              <Button variant="secondary" onClick={() => addToDaily({ grammarVideos: -1 }, today)} disabled={log.grammarVideos === 0} aria-label="Kurangi">
                −
              </Button>
              <Button variant="secondary" onClick={() => addToDaily({ grammarVideos: 1 }, today)}>
                + 1 video
              </Button>
              <a href={CURE_DOLLY_URL} target="_blank" rel="noreferrer" className="ml-auto text-sm text-shu-600 hover:underline">
                Buka YouTube ↗
              </a>
            </div>
          </div>
        </div>
      </Card>

      {/* Immersion */}
      <Card>
        <div className="flex items-start gap-3">
          <CheckCircle done={log.immersionMinutes >= settings.immersionGoal} />
          <div className="flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold">Immersion</h2>
              <span className="text-sm tabular-nums text-stone-500">
                {log.immersionMinutes} / {settings.immersionGoal} mnt
              </span>
            </div>
            <p className="mt-0.5 text-sm text-stone-500">
              Nonton anime, dengar lagu atau podcast Jepang. Patokannya 1 episode per hari, pakai subtitle Jepang kalau bisa.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={() => addToDaily({ immersionMinutes: -5 }, today)} disabled={log.immersionMinutes === 0} aria-label="Kurangi 5 menit">
                −5
              </Button>
              <Button variant="secondary" onClick={() => addToDaily({ immersionMinutes: 10 }, today)}>
                +10
              </Button>
              <Button variant="secondary" onClick={() => addToDaily({ immersionMinutes: 24 }, today)}>
                +1 episode
              </Button>
              <Button variant="secondary" onClick={() => addToDaily({ immersionMinutes: 4 }, today)} title="Dengar 1 lagu Jepang (±4 menit)">
                +1 lagu 🎧
              </Button>
              <a href={ROUTINE_URL} target="_blank" rel="noreferrer" className="ml-auto text-sm text-shu-600 hover:underline">
                Tips ↗
              </a>
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Riwayat belajar</h2>
        <Heatmap logs={allDaily} today={today} levelOf={levelOf} weeks={26} />
      </Card>

      {showBackupReminder && (
        <Card className="border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30">
          <p className="text-sm text-amber-900 dark:text-amber-200">
            {daysSinceBackup === null ? 'Kamu belum pernah backup.' : `Backup terakhir ${daysSinceBackup} hari lalu.`} Progres hanya tersimpan di
            perangkat ini.{' '}
            <Link to="/settings" className="font-semibold underline">
              Backup sekarang
            </Link>
          </p>
        </Card>
      )}

      <p className="pb-2 text-center text-xs text-stone-400">
        {KANA_GROUPS.length - settings.kanaUnlocked > 0
          ? `${settings.kanaUnlocked} dari ${KANA_GROUPS.length} grup kana terbuka`
          : 'Semua grup kana sudah terbuka 🎉'}
      </p>
    </div>
  )
}
