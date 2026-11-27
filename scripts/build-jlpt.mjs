/**
 * Builds src/data/jlpt/n5.json, n4.json, n3.json (committed to the repo).
 *
 * Word lists: open-anki-jlpt-decks (MIT), based on Jonathan Waller's JLPT lists (tanos.co.uk, CC BY).
 * Order: most frequent words first, using JMdict frequency tags (nf01 = top 500 words, … nf48),
 * so the daily new words are the most useful ones instead of alphabetical.
 *
 * Usage: node scripts/build-jlpt.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadJmdictSource } from './lib/jmdict.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'src', 'data', 'jlpt')
const REPO = 'jamsinclair/open-anki-jlpt-decks'
const UA = { 'User-Agent': 'nihongo-drill-build' }

/** RFC 4180-ish CSV parser (handles quoted fields with commas, quotes and newlines). */
function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += ch
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

const clean = (s) => s.replace(/[〜～]/g, '').trim()

function hash(s) {
  let h = 2166136261
  for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0
  return h
}

// ── Frequency ranks from JMdict ──
const jmdict = await loadJmdictSource(join(root, 'scripts', '.cache'))
const rankByPair = new Map()
const rankByForm = new Map()
const COMMON_TAGS = new Set(['news1', 'ichi1', 'spec1', 'spec2', 'gai1'])
const rankOf = (tags) => {
  let best = 99
  for (const t of tags) {
    const m = /^nf(\d\d)$/.exec(t)
    if (m) best = Math.min(best, Number(m[1]))
    else if (COMMON_TAGS.has(t)) best = Math.min(best, 49)
  }
  return best
}
const setMin = (map, key, v) => map.set(key, Math.min(map.get(key) ?? 99, v))
for (const w of jmdict.words) {
  for (const k of w.kanji) {
    const r = rankOf(k.tags)
    setMin(rankByForm, k.text, r)
    for (const kana of w.kana) setMin(rankByPair, `${k.text}|${kana.text}`, Math.max(r, rankOf(kana.tags)) === 99 ? r : Math.min(r, rankOf(kana.tags)))
  }
  for (const kana of w.kana) {
    const r = rankOf(kana.tags)
    setMin(rankByForm, kana.text, r)
    if (!w.kanji.length) setMin(rankByPair, `${kana.text}|${kana.text}`, r)
  }
}

// ── Word lists ──
const commit = (await (await fetch(`https://api.github.com/repos/${REPO}/commits/main`, { headers: UA })).json()).sha
if (!commit) throw new Error('Could not resolve the word list commit')
mkdirSync(outDir, { recursive: true })
const seen = new Set()
const summary = []

for (const level of ['n5', 'n4', 'n3']) {
  const url = `https://raw.githubusercontent.com/${REPO}/${commit}/src/${level}.csv`
  const res = await fetch(url, { headers: UA })
  if (!res.ok) throw new Error(`${level}: ${res.status}`)
  const [header, ...rows] = parseCsv(await res.text())
  const col = (name) => header.indexOf(name)
  const words = []
  for (const r of rows) {
    if (r.length < 3) continue
    let rawWord = clean(r[col('expression')] ?? '')
    let rawReading = clean(r[col('reading')] ?? '')
    let meaning = (r[col('meaning')] ?? '').replace(/\s+/g, ' ').trim()
    if (!rawWord || !rawReading || !meaning) continue
    // "べんきょう (する)" → reading べんきょう, noted as a する-verb
    if (/\(する\)/.test(rawReading)) {
      rawReading = rawReading.replace(/\s*\(する\)/g, '')
      meaning = `${meaning} (+する = kata kerja)`
    }
    // Grammar patterns like "(て) しまう" / "パート (タイム)": drop the parenthesis, keep it as a note.
    const notes = []
    const stripParens = (x) => x.replace(/\s*[(（][^)）]*[)）]\s*/g, '').trim()
    if (/[(（]/.test(rawWord)) {
      const pattern = rawWord.replace(/\s+/g, '')
      if (!/かん/.test(pattern)) notes.push(`pola: ${pattern}`)
      rawWord = stripParens(rawWord)
      rawReading = stripParens(rawReading)
    }
    rawReading = stripParens(rawReading)
    // A few entries have word and reading swapped (いただく / 頂く).
    if (/^[぀-ヿー]+$/.test(rawWord) && /[一-鿿]/.test(rawReading)) [rawWord, rawReading] = [rawReading, rawWord]
    // Alternative forms "足; 脚" / readings "いく; ゆく": keep a matching primary pair, note the rest.
    const forms = rawWord.split(/\s*[;、]\s*/).filter(Boolean)
    const readings = rawReading.split(/\s*[;、]\s*/).filter(Boolean)
    let word = forms[0]
    let reading = readings[0]
    if (forms.length === readings.length) {
      reading = readings[0]
    } else if (forms.length > 1) {
      word = forms.find((f) => rankByPair.has(`${f}|${reading}`)) ?? forms[0]
    }
    const others = [...forms.filter((f) => f !== word), ...readings.filter((x) => x !== reading && !forms.includes(x))]
    if (others.length) notes.push(`juga: ${others.join(', ')}`)
    const note = notes.length ? notes.join(' · ') : undefined
    if (!word || !reading) continue
    const key = `${word}|${reading}`
    if (seen.has(key)) continue // keep the word in the easiest level it appears in
    seen.add(key)
    const rank = rankByPair.get(key) ?? rankByForm.get(word) ?? 99
    words.push({ word, reading, meaning: meaning.length > 140 ? meaning.slice(0, 137) + '…' : meaning, note, rank })
  }
  words.sort((a, b) => a.rank - b.rank || hash(a.word) - hash(b.word))
  const out = {
    level: level.toUpperCase(),
    source: `${REPO}@${commit.slice(0, 7)} (MIT; based on tanos.co.uk JLPT lists, CC BY), ordered by JMdict frequency`,
    // [word, reading, meaning, note?]
    words: words.map((w) => (w.note ? [w.word, w.reading, w.meaning, w.note] : [w.word, w.reading, w.meaning])),
  }
  writeFileSync(join(outDir, `${level}.json`), JSON.stringify(out, null, 0))
  summary.push(`${level.toUpperCase()}: ${words.length} kata`)
}
console.log(`[jlpt] ${summary.join(', ')}`)
