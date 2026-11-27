import { Link } from 'react-router-dom'
import { useSongs, useVocabMap } from '../../hooks'
import { Button, Card } from '../../components/ui'

export function SongsPage() {
  const songs = useSongs()
  const vocab = useVocabMap()
  if (!songs || !vocab) return null

  const wordsFrom = (id: string) => [...vocab.values()].filter((v) => v.sources.includes(`song:${id}`)).length

  return (
    <div className="space-y-4 pt-2">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Lagu Saya 🎵</h1>
        <Link to="/songs/new">
          <Button>+ Tambah lagu</Button>
        </Link>
      </div>

      {songs.length === 0 ? (
        <Card className="space-y-3">
          <p className="font-semibold">Belajar dari lagu favoritmu</p>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-stone-600 dark:text-stone-300">
            <li>Cari lirik lagunya (misalnya lagu SUPER BEAVER atau OP anime favoritmu) di situs lirik, lalu salin teks Jepangnya.</li>
            <li>Klik <b>+ Tambah lagu</b>, tempelkan liriknya, dan (opsional) link YouTube-nya.</li>
            <li>Furigana dan arti tiap kata muncul otomatis. Tambahkan kata-katanya ke deck untuk di-review tiap hari.</li>
            <li>Latih membaca lirik baris per baris sampai lancar, dan catat setiap kali kamu mendengarkan lagunya sebagai immersion.</li>
          </ol>
          <p className="text-xs text-stone-500">Lirik hanya tersimpan di perangkat ini (dan di file backup-mu), tidak dikirim ke mana pun.</p>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {songs.map((s) => (
            <Link key={s.id} to={`/songs/${s.id}`}>
              <Card className="h-full transition-colors hover:border-shu-500">
                <h2 className="font-jp text-lg font-semibold">{s.title}</h2>
                <p className="text-sm text-stone-500">{s.artist || '—'}</p>
                <p className="mt-2 text-xs text-stone-500">
                  {s.lyrics.split('\n').filter((l) => l.trim()).length} baris · {wordsFrom(s.id)} kata di deck · 🎧 {s.listens ?? 0}×
                </p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
