import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCardsByItem, useDaily, useReviewCounts, useSettings, useToday, useVocabMap } from '../../hooks'
import { formatInterval, memoryStatus, State, type MemoryStatus } from '../../srs/scheduler'
import { newRemainingToday, removeVocab, updateVocabMeaning } from '../../srs/vocab'
import { newKanjiRemainingToday } from '../../srs/kanji'
import { speak } from '../../lib/tts'
import { Furigana } from '../../components/Furigana'
import { Button, Card, Segmented, cx } from '../../components/ui'

const STATUS: Record<MemoryStatus, { label: string; cls: string }> = {
  new: { label: 'baru', cls: 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300' },
  learning: { label: 'belajar', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200' },
  known: { label: 'dikenal', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  mature: { label: 'dikuasai', cls: 'bg-emerald-200 text-emerald-900 dark:bg-emerald-800/60 dark:text-emerald-100' },
}

type Filter = 'all' | MemoryStatus
type Source = 'all' | 'N5' | 'N4' | 'N3' | 'song'

export function DeckPage() {
  const settings = useSettings()
  const vocab = useVocabMap()
  const cardsByItem = useCardsByItem()
  const today = useToday()
  const daily = useDaily(today)
  const counts = useReviewCounts(settings ? newRemainingToday(settings, daily) : 0, settings ? newKanjiRemainingToday(settings, daily) : 0)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [source, setSource] = useState<Source>('all')
  const [limit, setLimit] = useState(100)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')

  if (!settings || !vocab || !cardsByItem || !counts) return null

  const now = Date.now()
  const rows = [...vocab.values()]
    .map((v) => {
      const cards = cardsByItem.get(v.id) ?? []
      // A word whose cards were never reviewed is still "new", even though it is in the deck.
      const status: MemoryStatus = cards.every((c) => c.state === State.New) ? 'new' : memoryStatus(cards)
      const nextDue = cards.filter((c) => c.state !== State.New).reduce((m, c) => Math.min(m, c.due), Infinity)
      return { v, status, nextDue }
    })
    .filter((r) => filter === 'all' || r.status === filter)
    .filter((r) => source === 'all' || (source === 'song' ? r.v.sources.some((x) => x.startsWith('song:')) : r.v.level === source))
    .filter((r) => {
      const q = query.trim().toLowerCase()
      return !q || r.v.word.includes(q) || r.v.reading.includes(q) || r.v.meaning.toLowerCase().includes(q)
    })
    // Words you're working on first, then by when they'll come up.
    .sort(
      (a, b) =>
        Number(a.status === 'new') - Number(b.status === 'new') ||
        (a.nextDue === b.nextDue ? 0 : a.nextDue - b.nextDue) ||
        a.v.createdAt - b.v.createdAt,
    )

  const todo = counts.due + counts.fresh + counts.freshKanji

  return (
    <div className="space-y-4 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Kosakata</h1>
        <div className="flex gap-2">
          <Link to="/deck/listen">
            <Button variant="secondary">🔊 Latihan dengar</Button>
          </Link>
          <Link to="/review">
            <Button disabled={todo === 0}>Mulai review ({todo})</Button>
          </Link>
        </div>
      </div>

      <Card>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <div className="text-2xl font-bold tabular-nums">{counts.due}</div>
            <div className="text-xs text-stone-500">jatuh tempo</div>
          </div>
          <div>
            <div className="text-2xl font-bold tabular-nums">{counts.fresh}</div>
            <div className="text-xs text-stone-500">kata baru hari ini</div>
          </div>
          <div>
            <div className="text-2xl font-bold tabular-nums">{vocab.size}</div>
            <div className="text-xs text-stone-500">kata di deck</div>
          </div>
        </div>
      </Card>

      {vocab.size === 0 ? (
        <Card className="text-sm text-stone-600 dark:text-stone-300">
          Deck masih kosong. Mulai kosakata N5 dari kartu "Menuju N3" di <Link to="/" className="text-shu-600 underline">Hari Ini</Link>, atau
          tambahkan kata dari <Link to="/songs" className="text-shu-600 underline">Lagu Saya</Link>.
        </Card>
      ) : (
        <Card>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari kata / bacaan / arti…"
              className="min-w-48 flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm dark:border-stone-700 dark:bg-stone-900"
            />
            <Segmented<Filter>
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'Semua' },
                { value: 'new', label: 'Baru' },
                { value: 'learning', label: 'Belajar' },
                { value: 'known', label: 'Dikenal' },
                { value: 'mature', label: 'Dikuasai' },
              ]}
            />
            <Segmented<Source>
              value={source}
              onChange={setSource}
              options={[
                { value: 'all', label: 'Semua sumber' },
                { value: 'N5', label: 'N5' },
                { value: 'N4', label: 'N4' },
                { value: 'N3', label: 'N3' },
                { value: 'song', label: '🎵 Lagu' },
              ]}
            />
          </div>
          <ul className="divide-y divide-stone-200 dark:divide-stone-800">
            {rows.slice(0, limit).map(({ v, status, nextDue }) => (
              <li key={v.id} className="flex items-start gap-3 py-2.5">
                <button
                  type="button"
                  onClick={() => speak(v.reading, { voiceURI: settings.ttsVoiceURI, rate: settings.ttsRate })}
                  className="font-jp w-28 shrink-0 text-left text-xl leading-[1.8]"
                  title="Dengar"
                >
                  <Furigana surface={v.word} reading={v.reading} />
                </button>
                <div className="min-w-0 flex-1">
                  {editing === v.id ? (
                    <div className="flex gap-2">
                      <input
                        autoFocus
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            void updateVocabMeaning(v.id, draft.trim() || v.meaning)
                            setEditing(null)
                          } else if (e.key === 'Escape') setEditing(null)
                        }}
                        className="flex-1 rounded-lg border border-stone-300 bg-white px-2 py-1 text-sm dark:border-stone-700 dark:bg-stone-900"
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(v.id)
                        setDraft(v.meaning)
                      }}
                      className="text-left text-sm hover:underline"
                      title="Klik untuk mengubah arti"
                    >
                      {v.meaning}
                    </button>
                  )}
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-stone-500">
                    <span className={cx('rounded-full px-2 py-0.5', STATUS[status].cls)}>{STATUS[status].label}</span>
                    {Number.isFinite(nextDue) && <span>berikutnya {nextDue <= now ? 'sekarang' : `±${formatInterval(nextDue - now)}`}</span>}
                    {v.level && <span className="rounded bg-stone-100 px-1.5 dark:bg-stone-800">{v.level}</span>}
                    {v.contextSource && <span>🎵 {v.contextSource}</span>}
                    {v.note && <span>{v.note}</span>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => confirm(`Hapus "${v.word}" dari deck?`) && void removeVocab(v.id)}
                  className="text-xs text-stone-400 hover:text-red-600"
                  aria-label="Hapus"
                >
                  ✕
                </button>
              </li>
            ))}
            {rows.length === 0 && <li className="py-4 text-center text-sm text-stone-500">Tidak ada kata yang cocok.</li>}
          </ul>
          {rows.length > limit && (
            <div className="mt-3 text-center">
              <Button variant="secondary" onClick={() => setLimit((l) => l + 200)}>
                Tampilkan lebih banyak ({rows.length - limit} lagi)
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
