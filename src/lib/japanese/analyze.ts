import { tokenize, type Token } from '../wordMatch'
import type { KuromojiTokenizer } from './kuromoji'
import { hasKanji, isJapanese, isKanaChar, toHiragana } from './text'

export interface LyricToken {
  surface: string
  /** Reading of the surface form in hiragana ('' when unknown, e.g. for latin text) */
  reading: string
  /** Dictionary form (走っ → 走る) */
  base: string
  baseReading: string
  pos: string
  /** Worth learning as vocabulary (nouns, verbs, adjectives, adverbs…; not particles or symbols) */
  isContent: boolean
  /** Vocabulary key "base|reading" for content tokens */
  vocabKey?: string
}

export interface LyricLine {
  text: string
  tokens: LyricToken[]
}

const CONTENT_POS = new Set(['名詞', '動詞', '形容詞', '副詞', '連体詞', '感動詞', '接続詞'])
const SKIP_NOUN_DETAIL = new Set(['数', '非自立', '接尾', '特殊'])

const isKanaOnly = (s: string) => s.length > 0 && Array.from(s).every(isKanaChar)

export function vocabKey(word: string, reading: string): string {
  return `${word}|${reading}`
}

/**
 * Tokenizes lyrics line by line. `overrides` maps a surface form to a corrected reading
 * (songs often use special readings, e.g. 本気 → まじ).
 */
export function analyzeLyrics(text: string, tokenizer: KuromojiTokenizer, overrides: Record<string, string> = {}): LyricLine[] {
  const baseReadingCache = new Map<string, string>()
  const readingOf = (word: string): string => {
    if (overrides[word]) return overrides[word]
    const cached = baseReadingCache.get(word)
    if (cached !== undefined) return cached
    const r = tokenizer
      .tokenize(word)
      .map((t) => (t.reading && t.reading !== '*' ? toHiragana(t.reading) : toHiragana(t.surface_form)))
      .join('')
    baseReadingCache.set(word, r)
    return r
  }

  return text.split(/\r?\n/).map((raw) => {
    const lineText = raw.trimEnd()
    if (!lineText.trim()) return { text: '', tokens: [] }
    const tokens = tokenizer.tokenize(lineText).map((f): LyricToken => {
      const surface = f.surface_form
      let reading = f.reading && f.reading !== '*' ? toHiragana(f.reading) : isKanaOnly(surface) ? toHiragana(surface) : ''
      if (overrides[surface]) reading = overrides[surface]
      const base = f.basic_form && f.basic_form !== '*' ? f.basic_form : surface
      const japanese = isJapanese(surface)
      const isContent =
        japanese &&
        CONTENT_POS.has(f.pos) &&
        !(f.pos === '名詞' && SKIP_NOUN_DETAIL.has(f.pos_detail_1)) &&
        // single hiragana fragments (e.g. する→し) are rarely useful vocabulary on their own
        !(isKanaOnly(base) && base.length === 1)
      const baseReading = !isContent ? '' : base === surface ? reading : readingOf(base)
      return {
        surface,
        reading,
        base,
        baseReading,
        pos: f.pos,
        isContent: isContent && !!baseReading,
        vocabKey: isContent && baseReading ? vocabKey(base, baseReading) : undefined,
      }
    })
    return { text: lineText, tokens }
  })
}

export interface SongWord {
  key: string
  word: string
  reading: string
  /** First lyric line the word appears in (used as context on the flashcard) */
  context: string
  count: number
  hasKanji: boolean
}

/** Unique vocabulary in order of first appearance. */
export function uniqueWords(lines: LyricLine[]): SongWord[] {
  const map = new Map<string, SongWord>()
  for (const line of lines) {
    for (const t of line.tokens) {
      if (!t.vocabKey) continue
      const existing = map.get(t.vocabKey)
      if (existing) existing.count++
      else
        map.set(t.vocabKey, {
          key: t.vocabKey,
          word: t.base,
          reading: t.baseReading,
          context: line.text,
          count: 1,
          hasKanji: hasKanji(t.base),
        })
    }
  }
  return [...map.values()]
}

/**
 * Typing tokens for reading a whole lyric line aloud, reusing the kana drill's romaji rules.
 * Particles は/へ accept their spoken form ("wa"/"e"). Parts that can't be typed (latin, symbols)
 * are skipped.
 */
export function lineTypingTokens(line: LyricLine): Token[] {
  const out: Token[] = []
  for (const t of line.tokens) {
    if (!t.reading || !isJapanese(t.surface)) continue
    if (t.pos === '助詞' && t.surface === 'は') {
      out.push({ kana: 'は', options: ['wa', 'ha'], requires: [] })
      continue
    }
    if (t.pos === '助詞' && t.surface === 'へ') {
      out.push({ kana: 'へ', options: ['e', 'he'], requires: [] })
      continue
    }
    try {
      out.push(...tokenize(t.reading))
    } catch {
      // Unusual kana (ゎ, ヶ…) — leave it out of the typing target.
    }
  }
  return out
}
