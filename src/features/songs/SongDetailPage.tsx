import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toHiragana as romajiToHiragana } from 'wanakana'
import { addToDaily } from '../../db/repo'
import { db, type Song } from '../../db/schema'
import { useCardsByItem, useSettings, useSong, useToday } from '../../hooks'
import type { LyricToken } from '../../lib/japanese/analyze'
import { lineTypingTokens } from '../../lib/japanese/analyze'
import { hasKanji, toHiragana } from '../../lib/japanese/text'
import { speak } from '../../lib/tts'
import { tokensRomaji } from '../../lib/wordMatch'
import { memoryStatus, type MemoryStatus } from '../../srs/scheduler'
import { addVocab } from '../../srs/vocab'
import { Furigana } from '../../components/Furigana'
import { Button, Card, ProgressBar, Segmented, cx } from '../../components/ui'
import { glossFor, useSongAnalysis } from './useAnalysis'

const STATUS_STYLE: Record<MemoryStatus, string> = {
  new: 'decoration-transparent hover:bg-stone-100 dark:hover:bg-stone-800',
  learning: 'decoration-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40',
  known: 'decoration-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/40',
  mature: 'decoration-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40',
}

const STATUS_LABEL: Record<MemoryStatus, string> = {
  new: 'Belum di deck',
  learning: 'Sedang dipelajari',
  known: 'Dikenal',
  mature: 'Dikuasai',
}

/** Average length of a song, counted toward immersion when you mark it as listened. */
const SONG_MINUTES = 4

export function SongDetailPage() {
  const { id } = useParams()
  const song = useSong(id)
  const settings = useSettings()
  const cardsByItem = useCardsByItem()
  const today = useToday()
  const analysis = useSongAnalysis(song)
  const [showFurigana, setShowFurigana] = useState(true)
  const [showRomaji, setShowRomaji] = useState(false)
  const [selected, setSelected] = useState<{ token: LyricToken; line: string } | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const statusOf = (key: string | undefined) => memoryStatus(key ? cardsByItem?.get(key) : undefined)

  const stats = useMemo(() => {
    if (analysis.status !== 'ready' || !cardsByItem) return null
    const counts: Record<MemoryStatus, number> = { new: 0, learning: 0, known: 0, mature: 0 }
    for (const w of analysis.words) counts[memoryStatus(cardsByItem.get(w.key))]++
    return counts
  }, [analysis, cardsByItem])

  if (song === null) {
    return (
      <Card className="mt-4">
        Lagu tidak ditemukan. <Link to="/songs" className="text-shu-600 underline">Kembali ke daftar lagu</Link>
      </Card>
    )
  }
  if (!song || !settings) return null

  const say = (text: string) => speak(text, { voiceURI: settings.ttsVoiceURI, rate: settings.ttsRate })

  const markListened = async () => {
    await db.songs.update(song.id, { listens: (song.listens ?? 0) + 1 })
    await addToDaily({ immersionMinutes: SONG_MINUTES }, today)
    setMessage(`+${SONG_MINUTES} menit immersion dicatat 🎧`)
  }

  const addWords = async (onlyCommon: boolean) => {
    if (analysis.status !== 'ready') return
    const items = analysis.words
      .filter((w) => statusOf(w.key) === 'new')
      .map((w) => ({ w, entry: analysis.dict.lookup(w.word, w.reading) }))
      .filter(({ entry }) => entry && (!onlyCommon || entry.common))
      .map(({ w, entry }) => ({ word: w.word, reading: w.reading, meaning: entry!.gloss, context: w.context }))
    const added = await addVocab(items, `song:${song.id}`, { contextSource: song.title })
    setMessage(added ? `${added} kata ditambahkan ke deck. Mulai review dari halaman Hari Ini.` : 'Tidak ada kata baru untuk ditambahkan.')
  }

  const total = stats ? stats.new + stats.learning + stats.known + stats.mature : 0
  const knownCount = stats ? stats.known + stats.mature : 0
  const newCommon =
    analysis.status === 'ready'
      ? analysis.words.filter((w) => statusOf(w.key) === 'new' && analysis.dict.lookup(w.word, w.reading)?.common).length
      : 0
  const newAll =
    analysis.status === 'ready' ? analysis.words.filter((w) => statusOf(w.key) === 'new' && analysis.dict.lookup(w.word, w.reading)).length : 0

  return (
    <div className="space-y-4 pt-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/songs" className="text-sm text-stone-500 hover:underline">
            ← Lagu Saya
          </Link>
          <h1 className="font-jp text-2xl font-bold">{song.title}</h1>
          {song.artist && <p className="text-stone-500">{song.artist}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {song.url && (
            <a href={song.url} target="_blank" rel="noreferrer">
              <Button variant="secondary">▶ Putar lagu</Button>
            </a>
          )}
          <Button variant="secondary" onClick={markListened} title={`Catat ${SONG_MINUTES} menit immersion`}>
            🎧 +1 didengar{song.listens ? ` (${song.listens})` : ''}
          </Button>
          <Link to={`/songs/${song.id}/drill`}>
            <Button>⌨ Latihan baca</Button>
          </Link>
          <Link to={`/songs/${song.id}/edit`}>
            <Button variant="ghost">Edit</Button>
          </Link>
        </div>
      </div>

      {message && (
        <Card className="border-emerald-300 bg-emerald-50 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          {message}
        </Card>
      )}

      {analysis.status === 'loading' && (
        <Card className="text-sm text-stone-500">
          Memuat penganalisis bahasa Jepang dan kamus… (sekitar 20 MB, hanya pertama kali; setelah itu tersimpan untuk offline)
        </Card>
      )}
      {analysis.status === 'error' && (
        <Card className="border-red-300 bg-red-50 text-sm text-red-900 dark:bg-red-950/40 dark:text-red-200">{analysis.error}</Card>
      )}

      {analysis.status === 'ready' && stats && (
        <Card>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">
              Kamu paham {total ? Math.round((knownCount / total) * 100) : 0}% kata di lagu ini
            </h2>
            <span className="text-sm text-stone-500">{total} kata unik</span>
          </div>
          <ProgressBar value={knownCount} max={total} className="mt-2" />
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500">
            <span><span className="text-emerald-600">■</span> dikenal {knownCount}</span>
            <span><span className="text-amber-500">■</span> sedang dipelajari {stats.learning}</span>
            <span>□ belum di deck {stats.new}</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={() => addWords(true)} disabled={newCommon === 0}>
              + Tambah kata umum ke deck ({newCommon})
            </Button>
            <Button variant="secondary" onClick={() => addWords(false)} disabled={newAll === 0}>
              + Semua kata ({newAll})
            </Button>
          </div>
          <p className="mt-2 text-xs text-stone-500">
            "Kata umum" = kata yang sering dipakai sehari-hari menurut kamus, jadi paling berguna dipelajari duluan.
          </p>
        </Card>
      )}

      {analysis.status === 'ready' && (
        <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
          <Card>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <Segmented
                value={showFurigana ? 'on' : 'off'}
                onChange={(v) => setShowFurigana(v === 'on')}
                options={[
                  { value: 'on', label: 'Furigana' },
                  { value: 'off', label: 'Tanpa furigana' },
                ]}
              />
              <Segmented
                value={showRomaji ? 'on' : 'off'}
                onChange={(v) => setShowRomaji(v === 'on')}
                options={[
                  { value: 'off', label: 'Tanpa romaji' },
                  { value: 'on', label: 'Romaji' },
                ]}
              />
            </div>
            <p className="mb-3 text-xs text-stone-500">Klik kata untuk melihat arti, bacaan, dan menambahkannya ke deck.</p>
            <div className="font-jp space-y-1 text-xl leading-[2.4]">
              {analysis.lines.map((line, li) =>
                line.tokens.length === 0 ? (
                  <div key={li} className="h-4" />
                ) : (
                  <div key={li}>
                    <div>
                      {line.tokens.map((t, ti) =>
                        t.isContent ? (
                          <button
                            key={ti}
                            type="button"
                            onClick={() => setSelected({ token: t, line: line.text })}
                            className={cx(
                              'rounded underline decoration-2 underline-offset-[6px] transition-colors',
                              STATUS_STYLE[statusOf(t.vocabKey)],
                              selected?.token === t && 'bg-shu-100 dark:bg-shu-700/30',
                            )}
                          >
                            <Furigana surface={t.surface} reading={t.reading} show={showFurigana} />
                          </button>
                        ) : (
                          <span key={ti}>
                            <Furigana surface={t.surface} reading={t.reading} show={showFurigana && hasKanji(t.surface)} />
                          </span>
                        ),
                      )}
                    </div>
                    {showRomaji && <div className="-mt-2 font-sans text-sm leading-normal text-stone-500">{tokensRomaji(lineTypingTokens(line))}</div>}
                  </div>
                ),
              )}
            </div>
          </Card>

          <div className="lg:sticky lg:top-4 lg:self-start">
            {selected ? (
              <WordPanel
                key={selected.token.vocabKey}
                token={selected.token}
                line={selected.line}
                song={song}
                status={statusOf(selected.token.vocabKey)}
                gloss={glossFor(analysis.dict, selected.token.base, selected.token.baseReading, selected.token.surface)}
                common={!!analysis.dict.lookup(selected.token.base, selected.token.baseReading)?.common}
                onSpeak={say}
                onClose={() => setSelected(null)}
              />
            ) : (
              <Card className="text-sm text-stone-500">
                <p className="mb-2 font-medium text-stone-700 dark:text-stone-300">Warna garis bawah:</p>
                <p><span className="text-emerald-600">━</span> sudah kamu kenal</p>
                <p><span className="text-amber-500">━</span> sedang dipelajari</p>
                <p>tanpa garis = belum di deck</p>
              </Card>
            )}
          </div>
        </div>
      )}

      <p className="pb-2 text-center text-xs text-stone-400">
        Lirik hanya tersimpan di perangkat ini. Arti kata dari JMdict (EDRDG, CC BY-SA 4.0).
      </p>
    </div>
  )
}

function WordPanel({
  token,
  line,
  song,
  status,
  gloss,
  common,
  onSpeak,
  onClose,
}: {
  token: LyricToken
  line: string
  song: Song
  status: MemoryStatus
  gloss: string
  common: boolean
  onSpeak: (text: string) => void
  onClose: () => void
}) {
  const [meaning, setMeaning] = useState(gloss)
  const [added, setAdded] = useState(false)

  const add = async () => {
    await addVocab([{ word: token.base, reading: token.baseReading, meaning: meaning || '(arti belum diisi)', context: line }], `song:${song.id}`, { contextSource: song.title })
    setAdded(true)
  }

  const editReading = async () => {
    const input = prompt(
      `Bacaan untuk "${token.surface}" di lagu ini (hiragana atau romaji). Kosongkan untuk kembali ke bacaan otomatis.`,
      token.reading,
    )
    if (input === null) return
    const overrides = { ...song.overrides }
    const value = toHiragana(romajiToHiragana(input.trim()))
    if (value) overrides[token.surface] = value
    else delete overrides[token.surface]
    await db.songs.update(song.id, { overrides, updatedAt: Date.now() })
  }

  return (
    <Card className="animate-pop space-y-3">
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={() => onSpeak(token.baseReading)} className="text-left" title="Dengar">
          <div className="font-jp text-3xl font-medium">
            <Furigana surface={token.base} reading={token.baseReading} />
          </div>
          <div className="text-sm text-stone-500">
            {token.baseReading} 🔊{token.surface !== token.base && <> · di lirik: <span className="font-jp">{token.surface}</span></>}
          </div>
        </button>
        <button type="button" onClick={onClose} className="text-stone-400 hover:text-stone-700" aria-label="Tutup">
          ✕
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5 text-xs">
        <span className="rounded-full bg-stone-100 px-2 py-0.5 dark:bg-stone-800">{STATUS_LABEL[added ? 'learning' : status]}</span>
        {common && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">kata umum</span>}
      </div>
      {status === 'new' && !added ? (
        <>
          <label className="block text-xs text-stone-500">
            Arti (bisa kamu ubah, misalnya ke bahasa Indonesia)
            <textarea
              value={meaning}
              onChange={(e) => setMeaning(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white p-2 text-sm text-stone-800 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
              placeholder="Arti tidak ditemukan di kamus, isi sendiri"
            />
          </label>
          <Button onClick={add} className="w-full">
            + Tambah ke deck
          </Button>
        </>
      ) : (
        <p className="text-sm text-stone-700 dark:text-stone-300">{gloss || 'Arti tidak ditemukan di kamus.'}</p>
      )}
      {added && <p className="text-xs text-emerald-700 dark:text-emerald-400">✓ Masuk deck. Akan muncul di review.</p>}
      <button type="button" onClick={editReading} className="text-xs text-stone-500 underline underline-offset-2">
        Bacaan di lagu ini beda? Ubah bacaan
      </button>
    </Card>
  )
}
