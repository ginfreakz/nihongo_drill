export type JlptLevel = 'N5' | 'N4' | 'N3'

/** Levels in learning order. */
export const JLPT_LEVELS: JlptLevel[] = ['N5', 'N4', 'N3']

export interface JlptWord {
  word: string
  reading: string
  meaning: string
  note?: string
}

/** Word counts per level (kept in sync by the test suite). */
export const JLPT_COUNTS: Record<JlptLevel, number> = { N5: 713, N4: 661, N3: 2136 }

type RawWord = [string, string, string, string?]

const loaders: Record<JlptLevel, () => Promise<{ default: { words: string[][] } }>> = {
  N5: () => import('./n5.json'),
  N4: () => import('./n4.json'),
  N3: () => import('./n3.json'),
}

/** Loads a level's word list (most frequent words first). Lists are code-split and loaded on demand. */
export async function loadJlptLevel(level: JlptLevel): Promise<JlptWord[]> {
  const mod = await loaders[level]()
  return (mod.default.words as RawWord[]).map(([word, reading, meaning, note]) => ({ word, reading, meaning, note }))
}
