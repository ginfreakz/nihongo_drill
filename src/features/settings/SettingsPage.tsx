import { useRef, useState } from 'react'
import { KANA_GROUPS } from '../../data/kana'
import { defaultSettings, updateSettings } from '../../db/repo'
import { ALL_TABLES, db, type KanaMinutesSetting, type Pace } from '../../db/schema'
import { NEW_KANJI_PER_DAY, NEW_PER_DAY } from '../../srs/scheduler'
import { useSettings } from '../../hooks'
import { BackupError, createBackup, downloadJson, parseBackup, restoreBackup } from '../../lib/backup'
import { dayKey } from '../../lib/day'
import { speak, ttsSupported, useJapaneseVoices } from '../../lib/tts'
import { Button, Card, Segmented } from '../../components/ui'

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{label}</p>
      {children}
      {hint && <p className="text-xs text-stone-500">{hint}</p>}
    </div>
  )
}

export function SettingsPage() {
  const settings = useSettings()
  const { voices, loaded } = useJapaneseVoices()
  const fileRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  if (!settings) return null

  const exportData = async () => {
    const backup = await createBackup()
    downloadJson(`nihongo-drill-backup-${dayKey()}.json`, backup)
    await updateSettings({ lastBackupAt: Date.now() })
    setMessage({ kind: 'ok', text: 'Backup diunduh. Simpan file-nya di tempat aman (misalnya Google Drive).' })
  }

  const importData = async (file: File) => {
    try {
      const backup = parseBackup(await file.text())
      const when = new Date(backup.exportedAt).toLocaleString('id-ID')
      if (!confirm(`Pulihkan backup dari ${when}? Semua progres di perangkat ini akan DIGANTI dengan isi backup.`)) return
      await restoreBackup(backup)
      await updateSettings({ lastBackupAt: Date.now() })
      setMessage({ kind: 'ok', text: 'Backup berhasil dipulihkan.' })
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof BackupError ? e.message : `Gagal memulihkan: ${String(e)}` })
    }
  }

  const resetAll = async () => {
    const answer = prompt('Ini akan menghapus SEMUA progres di perangkat ini. Ketik HAPUS untuk melanjutkan.')
    if (answer?.trim().toUpperCase() !== 'HAPUS') return
    await db.transaction('rw', ALL_TABLES.map((t) => db.table(t)), async () => {
      for (const t of ALL_TABLES) await db.table(t).clear()
      await db.settings.put(defaultSettings())
    })
    setMessage({ kind: 'ok', text: 'Semua data sudah dihapus. Mulai dari hari ke-1 lagi.' })
  }

  return (
    <div className="space-y-4 pt-2">
      <h1 className="text-2xl font-bold">Pengaturan</h1>

      {message && (
        <Card
          className={
            message.kind === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-red-300 bg-red-50 text-sm text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200'
          }
        >
          {message.text}
        </Card>
      )}

      <Card className="space-y-4">
        <h2 className="font-semibold">Target harian</h2>
        <Field label="Latihan kana" hint="Otomatis mengikuti routine: 10 menit di hari ke-1 sampai ke-6, lalu 5 menit mulai hari ke-7.">
          <Segmented<KanaMinutesSetting>
            value={settings.kanaMinutes}
            onChange={(v) => updateSettings({ kanaMinutes: v })}
            options={[
              { value: 'auto', label: 'Otomatis' },
              { value: 3, label: '3 mnt' },
              { value: 5, label: '5 mnt' },
              { value: 10, label: '10 mnt' },
              { value: 15, label: '15 mnt' },
            ]}
          />
        </Field>
        <Field
          label="Kata & kanji baru per hari"
          hint="Santai ≈ semua kata N3 dalam 12 bulan, Normal ≈ 8–9 bulan, Ngebut ≈ 6 bulan (seperti routine aslinya). Review yang jatuh tempo selalu ditampilkan semua."
        >
          <Segmented<Pace>
            value={settings.pace}
            onChange={(v) => updateSettings({ pace: v })}
            options={[
              { value: 'santai', label: `Santai (${NEW_PER_DAY.santai} kata + ${NEW_KANJI_PER_DAY.santai} kanji)` },
              { value: 'normal', label: `Normal (${NEW_PER_DAY.normal} + ${NEW_KANJI_PER_DAY.normal})` },
              { value: 'ngebut', label: `Ngebut (${NEW_PER_DAY.ngebut} + ${NEW_KANJI_PER_DAY.ngebut})` },
            ]}
          />
        </Field>
        <Field label="Grammar (video per hari)">
          <Segmented value={settings.grammarGoal} onChange={(v) => updateSettings({ grammarGoal: v })} options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))} />
        </Field>
        <Field label="Immersion (menit per hari)">
          <Segmented
            value={settings.immersionGoal}
            onChange={(v) => updateSettings({ immersionGoal: v })}
            options={[15, 25, 45, 60, 90].map((n) => ({ value: n, label: `${n}` }))}
          />
        </Field>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Kana</h2>
        <Field
          label="Grup yang terbuka"
          hint="Normalnya grup baru terbuka otomatis saat grup sebelumnya kamu kuasai. Ubah manual kalau kamu sudah hafal sebagian huruf."
        >
          <select
            value={settings.kanaUnlocked}
            onChange={(e) => updateSettings({ kanaUnlocked: Number(e.target.value) })}
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm dark:border-stone-700 dark:bg-stone-900"
          >
            {KANA_GROUPS.map((g, i) => (
              <option key={g.id} value={i + 1}>
                {i + 1}. {g.script === 'hiragana' ? 'Hiragana' : 'Katakana'}: sampai {g.label}
              </option>
            ))}
          </select>
        </Field>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Suara (text-to-speech)</h2>
        <Field label="Putar suara otomatis" hint="Matikan kalau sedang di kantor atau tempat umum. Bisa juga diganti cepat lewat tombol 🔊/🔇 saat latihan. Mode Dengar & pilih tetap bersuara.">
          <Segmented
            value={settings.autoSpeak ? 'on' : 'off'}
            onChange={(v) => updateSettings({ autoSpeak: v === 'on' })}
            options={[
              { value: 'on', label: '🔊 Nyala' },
              { value: 'off', label: '🔇 Senyap' },
            ]}
          />
        </Field>
        {!ttsSupported() ? (
          <p className="text-sm text-red-700">Browser ini tidak mendukung text-to-speech.</p>
        ) : loaded && voices.length === 0 ? (
          <div className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            <p className="font-semibold">Suara bahasa Jepang belum terpasang.</p>
            <p>
              <b>Windows:</b> Settings → Time &amp; language → Language &amp; region → Add a language → Japanese, lalu centang <i>Text-to-speech</i>.
              Setelah itu restart browser.
            </p>
            <p>
              <b>Android:</b> Settings → System → Languages → Text-to-speech → Google → Install voice data → Japanese.
            </p>
          </div>
        ) : (
          <Field label="Suara">
            <select
              value={settings.ttsVoiceURI ?? ''}
              onChange={(e) => updateSettings({ ttsVoiceURI: e.target.value || undefined })}
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm dark:border-stone-700 dark:bg-stone-900"
            >
              <option value="">Otomatis</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label={`Kecepatan bicara: ${settings.ttsRate.toFixed(1)}×`}>
          <input
            type="range"
            min={0.5}
            max={1.3}
            step={0.1}
            value={settings.ttsRate}
            onChange={(e) => updateSettings({ ttsRate: Number(e.target.value) })}
            className="w-full accent-shu-600"
          />
        </Field>
        <Button variant="secondary" onClick={() => speak('こんにちは。にほんごを べんきょう します。', { voiceURI: settings.ttsVoiceURI, rate: settings.ttsRate })}>
          🔊 Tes suara
        </Button>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Backup & pindah perangkat</h2>
        <p className="text-sm text-stone-500">
          Progres hanya tersimpan di browser perangkat ini. Untuk pindah laptop ↔ HP: <b>Export</b> di perangkat lama, kirim file-nya (misalnya lewat
          Google Drive atau WhatsApp), lalu <b>Import</b> di perangkat baru.
          {settings.lastBackupAt && <> Backup terakhir: {new Date(settings.lastBackupAt).toLocaleString('id-ID')}.</>}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={exportData}>⬇ Export backup</Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>
            ⬆ Import backup
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void importData(f)
            }}
          />
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Tentang</h2>
        <p className="text-sm text-stone-500">
          Metode belajar mengikuti routine{' '}
          <a href="https://learnjapanese.moe/routine/" target="_blank" rel="noreferrer" className="text-shu-600 hover:underline">
            TheMoeWay (learnjapanese.moe)
          </a>
          : drill kana tiap hari, lalu kosakata dan kanji dengan SRS, grammar, dan immersion. Target: setara JLPT N3.
        </p>
        <p className="text-xs text-stone-400">
          Kamus: JMdict © Electronic Dictionary Research and Development Group (CC BY-SA 4.0), via jmdict-simplified. Analisis kalimat: kuromoji
          (Apache-2.0) dengan kamus IPADIC. Daftar kosakata JLPT: open-anki-jlpt-decks (MIT), berbasis daftar Jonathan Waller (tanos.co.uk, CC BY).
          Kanji: KANJIDIC (EDRDG, CC BY-SA 4.0) via kanji-data (MIT). Penjadwalan review: FSRS (ts-fsrs).
        </p>
        <p className="text-xs text-stone-400">Mulai belajar: {settings.startDate}</p>
      </Card>

      <Card className="space-y-2 border-red-200 dark:border-red-900">
        <h2 className="font-semibold text-red-700 dark:text-red-400">Zona bahaya</h2>
        <Button variant="danger" onClick={resetAll}>
          Hapus semua data
        </Button>
      </Card>
    </div>
  )
}
