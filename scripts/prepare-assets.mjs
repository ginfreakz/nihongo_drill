/**
 * Prepares large static assets that are generated instead of committed:
 *  - public/kuromoji/   Japanese tokenizer dictionary (copied from node_modules/kuromoji)
 *  - public/dict/jmdict.json   compact JMdict (English glosses), downloaded from jmdict-simplified
 *
 * Runs automatically before `npm run dev` / `npm run build`. Use `--force` to rebuild the dictionary.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadJmdictSource } from './lib/jmdict.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const force = process.argv.includes('--force')

// ── 1. kuromoji dictionary ──
const kuroSrc = join(root, 'node_modules', 'kuromoji', 'dict')
const kuroDst = join(root, 'public', 'kuromoji')
mkdirSync(kuroDst, { recursive: true })
let copied = 0
for (const f of readdirSync(kuroSrc)) {
  const dst = join(kuroDst, f)
  if (!existsSync(dst) || statSync(dst).size !== statSync(join(kuroSrc, f)).size) {
    copyFileSync(join(kuroSrc, f), dst)
    copied++
  }
}
console.log(`[assets] kuromoji dictionary ready (${copied} file(s) copied)`)

// ── 2. JMdict ──
const dictDir = join(root, 'public', 'dict')
const dictFile = join(dictDir, 'jmdict.json')
if (existsSync(dictFile) && !force) {
  console.log('[assets] jmdict.json already present (use --force to rebuild)')
  process.exit(0)
}

const cacheDir = join(root, 'scripts', '.cache')
mkdirSync(cacheDir, { recursive: true })
mkdirSync(dictDir, { recursive: true })

const src = await loadJmdictSource(cacheDir)

/**
 * Compact format: { version, entries: [kanji[], kana[], gloss, common(0|1)] }
 * gloss = up to 3 senses ("; "-separated), each with up to 3 English glosses.
 */
const entries = []
for (const w of src.words) {
  const kanji = w.kanji.map((k) => k.text)
  const kana = w.kana.map((k) => k.text)
  const common = w.kanji.some((k) => k.common) || w.kana.some((k) => k.common) ? 1 : 0
  const gloss = w.sense
    .slice(0, 3)
    .map((s) => s.gloss.filter((g) => g.lang === 'eng').slice(0, 3).map((g) => g.text).join(', '))
    .filter(Boolean)
    .join('; ')
  if (!gloss) continue
  entries.push([kanji, kana, gloss, common])
}
const out = { version: src.version, dictDate: src.dictDate, source: 'JMdict (EDRDG, CC BY-SA 4.0) via jmdict-simplified', entries }
writeFileSync(dictFile, JSON.stringify(out))
console.log(`[assets] wrote jmdict.json: ${entries.length} entries, ${(statSync(dictFile).size / 1e6).toFixed(1)} MB`)
