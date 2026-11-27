/**
 * Builds src/data/kanji/kanji.json (committed): JLPT N5–N3 kanji with meanings, readings,
 * stroke counts and example words taken from the JLPT vocabulary lists in src/data/jlpt/.
 *
 * Source: davidluzgouveia/kanji-data (MIT) — KANJIDIC data (EDRDG, CC BY-SA 4.0) with
 * updated JLPT levels from Jonathan Waller's lists (tanos.co.uk). WaniKani fields are not used.
 *
 * Usage: node scripts/build-kanji.mjs   (run build-jlpt.mjs first)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const REPO = 'davidluzgouveia/kanji-data'
const UA = { 'User-Agent': 'nihongo-drill-build' }

const commit = (await (await fetch(`https://api.github.com/repos/${REPO}/commits/master`, { headers: UA })).json()).sha
if (!commit) throw new Error('Could not resolve kanji-data commit')
const res = await fetch(`https://raw.githubusercontent.com/${REPO}/${commit}/kanji-jouyou.json`, { headers: UA })
if (!res.ok) throw new Error(`kanji-jouyou.json: ${res.status}`)
const data = await res.json()

// Example words from our JLPT vocabulary (easiest level first, shorter words first).
const vocab = []
for (const [i, level] of ['n5', 'n4', 'n3'].entries()) {
  const words = JSON.parse(readFileSync(join(root, 'src', 'data', 'jlpt', `${level}.json`), 'utf8')).words
  words.forEach(([word, reading, meaning], order) => vocab.push({ word, reading, meaning, rank: i * 10000 + order }))
}

const LEVEL = { 5: 'N5', 4: 'N4', 3: 'N3' }
const entries = Object.entries(data)
  .filter(([, k]) => LEVEL[k.jlpt_new])
  .map(([char, k]) => {
    const examples = vocab
      .filter((v) => v.word.includes(char))
      .sort((a, b) => Math.floor(a.rank / 10000) - Math.floor(b.rank / 10000) || a.word.length - b.word.length || a.rank - b.rank)
      .filter((v, i, arr) => arr.findIndex((x) => x.word === v.word) === i) // 人 appears with several readings
      .slice(0, 3)
      .map((v) => [v.word, v.reading, v.meaning.split(/;/)[0].trim()])
    return {
      char,
      level: LEVEL[k.jlpt_new],
      strokes: k.strokes,
      freq: k.freq ?? 9999,
      meanings: (k.meanings ?? []).slice(0, 4),
      on: (k.readings_on ?? []).slice(0, 4),
      kun: (k.readings_kun ?? []).slice(0, 4),
      examples,
    }
  })
  // N5 first, then by how common the kanji is.
  .sort((a, b) => b.level.localeCompare(a.level) || a.freq - b.freq)

const counts = entries.reduce((m, e) => ({ ...m, [e.level]: (m[e.level] ?? 0) + 1 }), {})
mkdirSync(join(root, 'src', 'data', 'kanji'), { recursive: true })
writeFileSync(
  join(root, 'src', 'data', 'kanji', 'kanji.json'),
  JSON.stringify({
    source: `${REPO}@${commit.slice(0, 7)} (MIT; KANJIDIC © EDRDG, CC BY-SA 4.0; JLPT levels from tanos.co.uk)`,
    // [char, level, strokes, meanings[], on[], kun[], examples[[word, reading, meaning]]]
    kanji: entries.map((e) => [e.char, e.level, e.strokes, e.meanings, e.on, e.kun, e.examples]),
  }),
)
console.log(`[kanji] ${Object.entries(counts).map(([l, n]) => `${l}: ${n}`).join(', ')}`)
