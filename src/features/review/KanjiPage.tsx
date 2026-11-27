import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { JlptLevel } from '../../data/jlpt'
import { loadKanji, type KanjiEntry } from '../../data/kanji'
import { db } from '../../db/schema'
import { useSettings, useVocabMap } from '../../hooks'
import { speak } from '../../lib/tts'
import { formatInterval, memoryStatus, State, type MemoryStatus } from '../../srs/scheduler'
import { KANJI_DECK } from '../../srs/kanji'
import { KanjiDetail } from '../../components/KanjiDetail'
import { Card, Segmented, cx } from '../../components/ui'

const CELL: Record<MemoryStatus | 'locked', string> = {
  locked: 'border-stone-200 bg-white text-stone-400 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-600',
  new: 'border-stone-300 bg-white dark:border-stone-700 dark:bg-stone-900',
  learning: 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40',
  known: 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40',
  mature: 'border-emerald-500 bg-emerald-100 dark:border-emerald-600 dark:bg-emerald-900/50',
}

const LEGEND: [MemoryStatus | 'locked', string][] = [
  ['locked', 'belum di deck'],
  ['new', 'baru'],
  ['learning', 'belajar'],
  ['known', 'dikenal'],
  ['mature', 'dikuasai'],
]

export function KanjiPage() {
  const settings = useSettings()
  const vocab = useVocabMap()
  const cards = useLiveQuery(async () => new Map((await db.cards.where('deck').equals(KANJI_DECK).toArray()).map((c) => [c.itemId, c])), [])
  const [kanji, setKanji] = useState<KanjiEntry[] | null>(null)
  const [level, setLevel] = useState<JlptLevel>('N5')
  const [selected, setSelected] = useState<KanjiEntry | null>(null)

  useEffect(() => {
    void loadKanji().then(setKanji)
  }, [])

  if (!settings || !kanji || !cards || !vocab) return null

  const statusOf = (k: KanjiEntry): MemoryStatus | 'locked' => {
    const c = cards.get(k.char)
    if (!c) return 'locked'
    return c.state === State.New ? 'new' : memoryStatus([c])
  }
  const list = kanji.filter((k) => k.level === level)
  const counts = list.reduce(
    (m, k) => {
      const s = statusOf(k)
      m[s]++
      return m
    },
    { locked: 0, new: 0, learning: 0, known: 0, mature: 0 } as Record<MemoryStatus | 'locked', number>,
  )
  const selCard = selected ? cards.get(selected.char) : undefined
  const now = Date.now()

  return (
    <div className="space-y-4 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Kanji</h1>
        <Segmented<JlptLevel>
          value={level}
          onChange={(l) => {
            setLevel(l)
            setSelected(null)
          }}
          options={[
            { value: 'N5', label: 'N5' },
            { value: 'N4', label: 'N4' },
            { value: 'N3', label: 'N3' },
          ]}
        />
      </div>

      <Card className="text-sm text-stone-600 dark:text-stone-300">
        {list.length} kanji {level} · {counts.known + counts.mature} dikenal · {counts.learning} sedang dipelajari
        {counts.locked === list.length && (
          <>
            {' '}
            · kanji level ini belum masuk deck. Ia otomatis ditambahkan dari kartu "Menuju N3" di{' '}
            <Link to="/" className="text-shu-600 underline">
              Hari Ini
            </Link>
            .
          </>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <Card>
          <div className="mb-3 flex flex-wrap gap-3 text-[11px] text-stone-500">
            {LEGEND.map(([s, label]) => (
              <span key={s} className="flex items-center gap-1">
                <span className={cx('size-3 rounded border', CELL[s])} />
                {label}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-1.5">
            {list.map((k) => (
              <button
                key={k.char}
                type="button"
                onClick={() => setSelected(k)}
                title={k.meanings.join(', ')}
                className={cx(
                  'font-jp flex aspect-square items-center justify-center rounded-lg border text-2xl transition-transform active:scale-95',
                  CELL[statusOf(k)],
                  selected?.char === k.char && 'ring-2 ring-shu-500',
                )}
              >
                {k.char}
              </button>
            ))}
          </div>
        </Card>

        <div className="lg:sticky lg:top-4 lg:self-start">
          {selected ? (
            <Card className="animate-pop space-y-3">
              <div className="flex items-start justify-between">
                <button
                  type="button"
                  className="font-jp text-6xl leading-none"
                  onClick={() => selected.examples[0] && speak(selected.examples[0].reading, { voiceURI: settings.ttsVoiceURI, rate: settings.ttsRate })}
                >
                  {selected.char}
                </button>
                <button type="button" onClick={() => setSelected(null)} className="text-stone-400 hover:text-stone-700" aria-label="Tutup">
                  ✕
                </button>
              </div>
              <KanjiDetail entry={selected} inDeck={new Set(vocab.keys())} voiceURI={settings.ttsVoiceURI} rate={settings.ttsRate} />
              {selCard && selCard.state !== State.New && (
                <p className="text-xs text-stone-500">Review berikutnya {selCard.due <= now ? 'sekarang' : `±${formatInterval(selCard.due - now)}`}</p>
              )}
            </Card>
          ) : (
            <Card className="text-sm text-stone-500">Klik kanji untuk melihat arti, bacaan on/kun, dan contoh katanya.</Card>
          )}
        </div>
      </div>
      <p className="text-center text-xs text-stone-400">Data kanji: KANJIDIC (EDRDG, CC BY-SA 4.0) via kanji-data; level JLPT dari tanos.co.uk.</p>
    </div>
  )
}
