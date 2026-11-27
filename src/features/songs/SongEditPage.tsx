import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db, type Song } from '../../db/schema'
import { useSong } from '../../hooks'
import { isJapanese } from '../../lib/japanese/text'
import { Button, Card } from '../../components/ui'

const input =
  'w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm dark:border-stone-700 dark:bg-stone-900'

export function SongEditPage() {
  const { id } = useParams()
  const isNew = !id
  const existing = useSong(id)
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [url, setUrl] = useState('')
  const [lyrics, setLyrics] = useState('')
  const [loaded, setLoaded] = useState(isNew)

  useEffect(() => {
    if (existing && !loaded) {
      setTitle(existing.title)
      setArtist(existing.artist)
      setUrl(existing.url ?? '')
      setLyrics(existing.lyrics)
      setLoaded(true)
    }
  }, [existing, loaded])

  if (!isNew && existing === null) return <Card className="mt-4">Lagu tidak ditemukan.</Card>
  if (!loaded) return null

  const valid = title.trim() && isJapanese(lyrics)

  const save = async () => {
    const now = Date.now()
    const songId = existing?.id ?? crypto.randomUUID()
    const song: Song = {
      id: songId,
      title: title.trim(),
      artist: artist.trim(),
      url: url.trim() || undefined,
      lyrics: lyrics.replace(/\r\n/g, '\n').trim(),
      overrides: existing?.overrides ?? {},
      listens: existing?.listens ?? 0,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    await db.songs.put(song)
    navigate(`/songs/${songId}`, { replace: true })
  }

  const remove = async () => {
    if (!existing || !confirm(`Hapus lagu "${existing.title}"? Kata yang sudah masuk deck tetap ada.`)) return
    await db.songs.delete(existing.id)
    navigate('/songs', { replace: true })
  }

  return (
    <div className="space-y-4 pt-2">
      <h1 className="text-2xl font-bold">{isNew ? 'Tambah lagu' : 'Edit lagu'}</h1>
      <Card className="space-y-3">
        <label className="block space-y-1">
          <span className="text-sm font-medium">Judul</span>
          <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Judul lagu" autoFocus />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Penyanyi / band</span>
          <input className={input} value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="mis. SUPER BEAVER" />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Link lagu (opsional)</span>
          <input className={input} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" type="url" />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Lirik (bahasa Jepang)</span>
          <textarea
            className={`${input} font-jp min-h-72 leading-relaxed`}
            value={lyrics}
            onChange={(e) => setLyrics(e.target.value)}
            placeholder="Tempelkan lirik di sini, satu baris per baris lirik…"
          />
          <span className="block text-xs text-stone-500">
            Salin lirik dari situs lirik favoritmu. Lirik hanya tersimpan di perangkat ini. Baris berbahasa Inggris tetap ditampilkan, tapi tidak
            dianalisis.
          </span>
        </label>
        {lyrics && !isJapanese(lyrics) && <p className="text-sm text-amber-700">Liriknya belum berisi teks Jepang.</p>}
        <div className="flex flex-wrap gap-2">
          <Button onClick={save} disabled={!valid}>
            Simpan
          </Button>
          <Button variant="secondary" onClick={() => navigate(-1)}>
            Batal
          </Button>
          {!isNew && (
            <Button variant="danger" onClick={remove} className="ml-auto">
              Hapus lagu
            </Button>
          )}
        </div>
      </Card>
    </div>
  )
}
