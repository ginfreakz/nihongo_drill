# 日本語ドリル · Nihongo Drill

Webapp pribadi untuk belajar bahasa Jepang dari nol sampai setara **JLPT N3**, dengan drill harian berulang sampai jadi *muscle memory*.
Metodenya mengikuti routine [TheMoeWay](https://learnjapanese.moe/routine/).

PWA tanpa server: data tersimpan di browser (IndexedDB), bisa di-install di HP Android, dan jalan offline.

## Menjalankan

```bash
npm install
npm run dev            # http://localhost:5173
npm run dev -- --host  # buka dari HP di Wi-Fi yang sama (tanpa offline/PWA)
npm test               # unit test (Vitest)
npm run build          # build produksi ke dist/
npm run preview        # cek hasil build + service worker
```

`npm run dev` dan `npm run build` otomatis menjalankan `scripts/prepare-assets.mjs` lebih dulu. Script ini:

- menyalin kamus tokenizer kuromoji ke `public/kuromoji/`
- mengunduh JMdict sekali (±12 MB, butuh internet) lalu membuatnya jadi `public/dict/jmdict.json`

Kedua folder itu di-*generate*, tidak di-commit. Pakai `npm run assets -- --force` untuk memperbarui kamus.

## Status

- [x] **M1 – Fondasi + Kana**: dashboard Hari Ini (checklist, streak, heatmap), kana drill (ketik romaji + dengar & pilih) dengan bobot adaptif dan buka grup otomatis, tabel kana, pengaturan, export/import backup, PWA.
- [x] **M1.5 – Biar seru**: mnemonik visual (emoji + cerita bentuk + contoh kata) untuk semua kana, mode **Kata anime** (±190 kata, muncul sesuai huruf yang sudah terbuka), kata hari ini, combo 🔥, rekor pribadi, mode senyap 🔇.
- [x] **Lagu Saya + mesin SRS**: tempel lirik → furigana & arti otomatis, "% kata yang kamu paham", tambah kata ke deck, latihan baca lirik per baris, catat lagu sebagai immersion. Review harian dengan FSRS, halaman Kosakata.
- [x] **M2 – Kosakata N5–N3**: 3.510 kata JLPT (N5 713 · N4 661 · N3 2.136), diurutkan dari yang paling sering dipakai. Level baru masuk deck otomatis: N5 setelah hiragana dikuasai, level berikutnya saat 90% level sebelumnya sudah mulai dipelajari. Kartu baru bergantian antara kata dari lagu dan kata JLPT, ada kartu "Menuju N3" dengan perkiraan tanggal, dan latihan dengar & pilih arti.
- [x] **M3 – Kanji, grammar, statistik**: 612 kanji N5–N3 (arti, on/kun, goresan, contoh kata dari daftar JLPT) dalam review yang sama (Santai 2 / Normal 3 / Ngebut 4 kanji per hari, mulai 4 hari setelah kosakata level yang sama seperti routine), halaman Kanji, daftar ±200 poin grammar N5–N3 dengan checklist, catatan, dan link video/penjelasan, halaman Statistik (review per hari, perkiraan review, persentase ingat, riwayat setahun, kecepatan kana).
- [ ] **M4 – Polish & deploy**

## Aturan kana drill

- Grup terbuka berurutan: hiragana (あ行 → … → yōon), lalu katakana (+ kombinasi serapan).
- Grup berikutnya terbuka otomatis kalau grup terbaru: tiap huruf dilatih ≥5×, akurasi ≥95% (10 percobaan terakhir), rata-rata ≤1,5 dtk (≤2,5 dtk untuk huruf gabungan).
- Target harian otomatis: 10 menit di hari ke-1 sampai ke-6, lalu 5 menit. Hari baru dimulai jam 04:00.
- Kalau salah, kamu harus mengetik ulang jawaban yang benar, dan huruf itu muncul lagi 3 soal kemudian.

## SRS (review kosakata)

- FSRS dengan retensi 90%, langkah belajar 10 menit (setelan Anki dari routine).
- 1 kartu per kata: **ketik bacaannya** (romaji, dicek otomatis), lalu nilai sendiri apakah kamu ingat artinya.
- Kata baru per hari: Santai 10 / Normal 14 / Ngebut 20 (Pengaturan). Review yang jatuh tempo selalu ditampilkan semua.
- "Dikenal" = sudah lolos interval ≥ 7 hari; "dikuasai" = ≥ 21 hari.
- Speed Focus: peringatan di 15 detik, jawaban dibuka otomatis di 30 detik.

## Lirik & hak cipta

Lirik lagu ditempelkan sendiri oleh pengguna dan hanya disimpan di perangkatnya (IndexedDB + file backup). Repo ini tidak berisi lirik apa pun.

## Struktur

```
src/data/                  kana, mnemonik, daftar kata anime
src/db/                    skema Dexie (IndexedDB) + fungsi repo
src/lib/                   logika murni: tanggal, pencocokan romaji, progres kana, streak, TTS, backup
src/lib/japanese/          tokenizer (kuromoji), furigana, kamus (JMdict), analisis lirik
src/srs/                   penjadwal FSRS + deck kosakata
src/features/              halaman: today, kana, songs, review, settings
src/data/jlpt/             daftar kosakata JLPT (di-generate oleh scripts/build-jlpt.mjs, di-commit)
src/data/kanji/            kanji N5–N3 (di-generate oleh scripts/build-kanji.mjs, di-commit)
src/data/grammar.ts        daftar poin grammar N5–N3
scripts/prepare-assets.mjs menyiapkan kamus
```

## Lisensi data

- JMdict © Electronic Dictionary Research and Development Group, [CC BY-SA 4.0](https://www.edrdg.org/edrdg/licence.html), via [jmdict-simplified](https://github.com/scriptin/jmdict-simplified)
- Kanji: [kanji-data](https://github.com/davidluzgouveia/kanji-data) (MIT), berisi data KANJIDIC © EDRDG (CC BY-SA 4.0) dengan level JLPT dari tanos.co.uk
- Daftar kosakata JLPT: [open-anki-jlpt-decks](https://github.com/jamsinclair/open-anki-jlpt-decks) (MIT), berbasis daftar JLPT Jonathan Waller ([tanos.co.uk](http://www.tanos.co.uk/jlpt/), CC BY)
- [kuromoji.js](https://github.com/takuyaa/kuromoji.js) (Apache-2.0) dengan kamus IPADIC
- [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT)
