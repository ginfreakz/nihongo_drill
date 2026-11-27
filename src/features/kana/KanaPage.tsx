import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { KANA_BY_ID, KANA_GROUPS, type KanaGroup, type Script } from '../../data/kana'
import { updateSettings } from '../../db/repo'
import type { KanaStat } from '../../db/schema'
import { useDaily, useKanaStats, useSettings, useToday } from '../../hooks'
import { groupMastery, itemSkill, kanaGoalMinutes, type SkillLevel } from '../../lib/kanaProgress'
import { speak } from '../../lib/tts'
import { availableWords } from '../../lib/wordProgress'
import { MnemonicCard } from '../../components/MnemonicCard'
import { Button, Card, Segmented, cx } from '../../components/ui'

export type DrillMode = 'typing' | 'listen' | 'words'
export type ScriptFilter = 'all' | Script

const LEVEL_STYLE: Record<SkillLevel, string> = {
  new: 'border-stone-200 bg-white dark:border-stone-700 dark:bg-stone-900',
  weak: 'border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/40',
  learning: 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40',
  good: 'border-lime-300 bg-lime-50 dark:border-lime-800 dark:bg-lime-950/40',
  mastered: 'border-emerald-400 bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-900/50',
}

const LEGEND: { level: SkillLevel; label: string }[] = [
  { level: 'new', label: 'Baru' },
  { level: 'weak', label: 'Lemah' },
  { level: 'learning', label: 'Belajar' },
  { level: 'good', label: 'Bagus' },
  { level: 'mastered', label: 'Hafal' },
]

function pct(n: number) {
  return `${Math.round(n * 100)}%`
}

function secs(ms: number) {
  return `${(ms / 1000).toFixed(1).replace('.', ',')} dtk`
}

function GroupBlock({
  group,
  index,
  unlockedCount,
  stats,
  voiceURI,
  rate,
  selected,
  onSelect,
}: {
  group: KanaGroup
  index: number
  unlockedCount: number
  stats: Map<string, KanaStat>
  voiceURI?: string
  rate: number
  selected: string | null
  onSelect: (kana: string | null) => void
}) {
  const locked = index >= unlockedCount
  const isCurrent = index === unlockedCount - 1
  const mastery = groupMastery(group, stats)
  const cols = Math.max(...group.rows.map((r) => r.length))

  return (
    <div className={cx('rounded-xl border p-3', isCurrent ? 'border-shu-500' : 'border-stone-200 dark:border-stone-800', locked && 'opacity-60')}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-jp text-sm font-semibold">{group.label}</h3>
        <span className="text-xs text-stone-500">
          {locked ? '🔒 terkunci' : isCurrent ? 'sedang dipelajari' : '✓ terbuka'}
        </span>
      </div>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {group.rows.flatMap((row, r) =>
          row.map((id, c) => {
            if (!id) return <div key={`${r}-${c}`} />
            const item = KANA_BY_ID.get(id)!
            const skill = itemSkill(stats.get(id), group.targetMs)
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  speak(item.kana, { voiceURI, rate })
                  onSelect(selected === id ? null : id)
                }}
                title={skill.attempts ? `Akurasi ${pct(skill.accuracy)} · rata-rata ${secs(skill.avgMs)}` : 'Belum dilatih'}
                className={cx(
                  'flex flex-col items-center rounded-lg border py-1.5 transition-transform active:scale-95',
                  LEVEL_STYLE[locked ? 'new' : skill.level],
                  selected === id && 'ring-2 ring-shu-500',
                )}
              >
                <span className="font-jp text-xl leading-tight">{item.kana}</span>
                <span className="text-[11px] text-stone-500">{item.romaji[0]}</span>
              </button>
            )
          }),
        )}
      </div>
      {selected && group.items.some((i) => i.id === selected) && (
        <MnemonicCard kana={selected} voiceURI={voiceURI} rate={rate} showKana className="animate-pop mt-2" />
      )}
      {isCurrent && (
        <div className="mt-3 rounded-lg bg-stone-100 p-2.5 text-xs text-stone-600 dark:bg-stone-800/60 dark:text-stone-300">
          {index + 1 < KANA_GROUPS.length ? (
            <>
              <p className="mb-1 font-medium">Grup berikutnya terbuka kalau:</p>
              <ul className="space-y-0.5">
                <li>
                  {mastery.minAttempts >= 5 ? '✓' : '○'} tiap huruf dilatih ≥5× (sekarang min. {mastery.minAttempts}×)
                </li>
                <li>
                  {mastery.accuracy >= 0.95 ? '✓' : '○'} akurasi ≥95% (sekarang {mastery.minAttempts ? pct(mastery.accuracy) : '–'})
                </li>
                <li>
                  {mastery.avgMs > 0 && mastery.avgMs <= group.targetMs ? '✓' : '○'} rata-rata ≤ {secs(group.targetMs)} per huruf (sekarang{' '}
                  {mastery.avgMs ? secs(mastery.avgMs) : '–'})
                </li>
              </ul>
              <button
                type="button"
                className="mt-2 text-stone-500 underline underline-offset-2"
                onClick={() => {
                  if (confirm(`Sudah hafal ${group.label}? Grup berikutnya akan dibuka sekarang.`)) {
                    void updateSettings({ kanaUnlocked: unlockedCount + 1 })
                  }
                }}
              >
                Sudah hafal? Buka grup berikutnya sekarang
              </button>
            </>
          ) : (
            <p>Ini grup terakhir. Terus latih sampai hijau semua!</p>
          )}
        </div>
      )}
    </div>
  )
}

export function KanaPage() {
  const settings = useSettings()
  const stats = useKanaStats()
  const today = useToday()
  const log = useDaily(today)
  const navigate = useNavigate()
  const [mode, setMode] = useState<DrillMode>('typing')
  const [script, setScript] = useState<ScriptFilter>('all')
  const [duration, setDuration] = useState<number>(-1)
  const [view, setView] = useState<Script>('hiragana')
  const [selected, setSelected] = useState<string | null>(null)

  if (!settings || !stats) return null

  const wordCount = availableWords(settings).length
  const katakanaUnlocked = KANA_GROUPS.slice(0, settings.kanaUnlocked).some((g) => g.script === 'katakana')
  const goalSec = kanaGoalMinutes(settings, today) * 60
  const remaining = Math.max(0, goalSec - log.kanaSeconds)
  const durationOptions = [
    { value: -1, label: remaining > 0 ? `Sisa target (${Math.ceil(remaining / 60)} mnt)` : 'Target ✓ (2 mnt)' },
    { value: 60, label: '1 mnt' },
    { value: 180, label: '3 mnt' },
    { value: 300, label: '5 mnt' },
    { value: 600, label: '10 mnt' },
    { value: 0, label: 'Bebas' },
  ]

  const start = () => {
    const sec = duration === -1 ? (remaining > 0 ? Math.max(60, remaining) : 120) : duration
    const effectiveScript = script === 'katakana' && !katakanaUnlocked ? 'all' : script
    navigate(`/kana/drill?mode=${mode}&script=${effectiveScript}&sec=${sec}`)
  }

  const groupsForView = KANA_GROUPS.map((g, i) => ({ g, i })).filter(({ g }) => g.script === view)

  return (
    <div className="space-y-4 pt-2">
      <h1 className="text-2xl font-bold">Kana</h1>

      <Card>
        <h2 className="mb-3 font-semibold">Mulai latihan</h2>
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-stone-500 uppercase">Mode</p>
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: 'typing', label: '⌨ Ketik romaji' },
                { value: 'listen', label: '🔊 Dengar & pilih' },
                { value: 'words', label: `🎌 Kata anime (${wordCount})`, disabled: wordCount === 0 },
              ]}
            />
            {mode === 'words' && (
              <p className="mt-1.5 text-xs text-stone-500">
                Baca kata-kata yang familiar dari anime, hanya yang hurufnya sudah kamu pelajari. Makin banyak huruf terbuka, makin banyak katanya.
              </p>
            )}
          </div>
          <div className={mode === 'words' ? 'hidden' : ''}>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-stone-500 uppercase">Huruf</p>
            <Segmented
              value={script}
              onChange={setScript}
              options={[
                { value: 'all', label: 'Semua yang terbuka' },
                { value: 'hiragana', label: 'Hiragana' },
                { value: 'katakana', label: 'Katakana', disabled: !katakanaUnlocked },
              ]}
            />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-stone-500 uppercase">Durasi</p>
            <Segmented value={duration} onChange={setDuration} options={durationOptions} />
          </div>
          <Button onClick={start} className="w-full py-3 text-base">
            Mulai
          </Button>
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-semibold">Tabel</h2>
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: 'hiragana', label: 'ひらがな' },
              { value: 'katakana', label: 'カタカナ' },
            ]}
          />
        </div>
        <p className="mb-3 text-xs text-stone-500">
          Klik huruf untuk mendengar bunyinya dan melihat cara mengingatnya. Hari pertama, coba salin tabel ini ke kertas dengan tangan, sesuai saran routine.
        </p>
        <div className="mb-3 flex flex-wrap gap-2 text-[11px] text-stone-500">
          {LEGEND.map((l) => (
            <span key={l.level} className="flex items-center gap-1">
              <span className={cx('size-3 rounded border', LEVEL_STYLE[l.level])} />
              {l.label}
            </span>
          ))}
        </div>
        <div className="space-y-3">
          {groupsForView.map(({ g, i }) => (
            <GroupBlock
              key={g.id}
              group={g}
              index={i}
              unlockedCount={settings.kanaUnlocked}
              stats={stats}
              voiceURI={settings.ttsVoiceURI}
              rate={settings.ttsRate}
              selected={selected}
              onSelect={setSelected}
            />
          ))}
        </div>
      </Card>
    </div>
  )
}
