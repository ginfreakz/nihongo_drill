import { useEffect, useMemo, useState } from 'react'
import type { Song } from '../../db/schema'
import { analyzeLyrics, uniqueWords, type LyricLine, type SongWord } from '../../lib/japanese/analyze'
import { getDictionary, type Dictionary } from '../../lib/japanese/dictionary'
import { getTokenizer, type KuromojiTokenizer } from '../../lib/japanese/tokenizer'

export type AnalysisState =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'ready'; lines: LyricLine[]; words: SongWord[]; dict: Dictionary }

/** Loads the tokenizer + dictionary (once per app session) and analyzes the song's lyrics. */
export function useSongAnalysis(song: Song | null | undefined, { needDict = true } = {}): AnalysisState {
  const [tools, setTools] = useState<{ tokenizer: KuromojiTokenizer; dict: Dictionary | null } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([getTokenizer(), needDict ? getDictionary() : Promise.resolve(null)])
      .then(([tokenizer, dict]) => !cancelled && setTools({ tokenizer, dict }))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      cancelled = true
    }
  }, [needDict])

  const lyrics = song?.lyrics
  const overrides = song?.overrides
  const analysis = useMemo(() => {
    if (!tools || lyrics === undefined) return null
    const lines = analyzeLyrics(lyrics, tools.tokenizer, overrides ?? {})
    return { lines, words: uniqueWords(lines) }
  }, [tools, lyrics, overrides])

  if (error) return { status: 'error', error }
  if (!tools || !analysis) return { status: 'loading' }
  return { status: 'ready', ...analysis, dict: tools.dict as Dictionary }
}

/** Dictionary gloss for a song word: tries the dictionary form, then the surface form. */
export function glossFor(dict: Dictionary | null, word: string, reading: string, surface?: string): string {
  if (!dict) return ''
  return dict.lookup(word, reading)?.gloss ?? (surface ? dict.lookup(surface)?.gloss : undefined) ?? ''
}
