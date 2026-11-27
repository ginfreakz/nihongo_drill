import type { JlptLevel } from '../jlpt'

export interface KanjiExample {
  word: string
  reading: string
  meaning: string
}

export interface KanjiEntry {
  char: string
  level: JlptLevel
  strokes: number
  meanings: string[]
  /** On'yomi in hiragana (shown in katakana) */
  on: string[]
  /** Kun'yomi; "ひと.つ" marks okurigana after the dot */
  kun: string[]
  examples: KanjiExample[]
}

/** Kanji counts per level (kept in sync by the test suite). */
export const KANJI_COUNTS: Record<JlptLevel, number> = { N5: 79, N4: 166, N3: 367 }

type Raw = [string, JlptLevel, number, string[], string[], string[], [string, string, string][]]

let cache: Promise<KanjiEntry[]> | null = null

/** All N5–N3 kanji, N5 first and most common first within a level. Loaded on demand. */
export function loadKanji(): Promise<KanjiEntry[]> {
  cache ??= import('./kanji.json').then((m) =>
    (m.default.kanji as unknown as Raw[]).map(([char, level, strokes, meanings, on, kun, ex]) => ({
      char,
      level,
      strokes,
      meanings,
      on,
      kun,
      examples: ex.map(([word, reading, meaning]) => ({ word, reading, meaning })),
    })),
  )
  return cache
}

/** "ひと.つ" → "ひと(つ)", "-び" → "〜び" */
export function formatKun(kun: string): string {
  return kun.replace(/^-/, '〜').replace(/-$/, '〜').replace(/\.(.+)$/, '($1)')
}
