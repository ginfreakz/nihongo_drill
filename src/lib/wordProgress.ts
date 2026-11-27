import type { Word } from '../data/words'
import type { AppSettings, WordStat } from '../db/schema'
import { MAX_COUNTED_MS, unlockedGroups } from './kanaProgress'
import { readableWords } from './wordMatch'

const RECENT = 10

export function unlockedKanaIds(settings: Pick<AppSettings, 'kanaUnlocked'>): Set<string> {
  return new Set(unlockedGroups(settings).flatMap((g) => g.items.map((i) => i.id)))
}

export function availableWords(settings: Pick<AppSettings, 'kanaUnlocked'>): Word[] {
  return readableWords(unlockedKanaIds(settings))
}

export function recordWordAttempt(stat: WordStat | undefined, id: string, ok: boolean, ms: number, now: number): WordStat {
  const base: WordStat = stat ?? { id, recent: [], total: 0, correct: 0, lastSeen: now }
  return {
    ...base,
    recent: [...base.recent, { ok, ms: Math.min(Math.round(ms), MAX_COUNTED_MS * 3), t: now }].slice(-RECENT),
    total: base.total + 1,
    correct: base.correct + (ok ? 1 : 0),
    lastSeen: now,
  }
}

/** A word counts as "known" after 3 correct answers in a row. */
export function isWordKnown(stat: WordStat | undefined): boolean {
  if (!stat || stat.recent.length < 3) return false
  return stat.recent.slice(-3).every((a) => a.ok)
}

export function pickWord(
  pool: Word[],
  stats: Map<string, WordStat>,
  recent: string[],
  rng: () => number = Math.random,
): Word {
  const avoid = new Set(recent.slice(-Math.min(6, Math.max(0, pool.length - 2))))
  const list = pool.filter((w) => !avoid.has(w.kana))
  const candidates = list.length ? list : pool
  const weights = candidates.map((w) => {
    const s = stats.get(w.kana)
    if (!s || s.recent.length === 0) return 2.5
    const wrong = s.recent.filter((a) => !a.ok).length / s.recent.length
    return (isWordKnown(s) ? 0.6 : 1.2) + wrong * 4
  })
  const total = weights.reduce((a, b) => a + b, 0)
  let r = rng() * total
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i]
    if (r <= 0) return candidates[i]
  }
  return candidates[candidates.length - 1]
}

/** Deterministic "word of the day" from the words the learner can already read. */
export function wordOfTheDay(pool: Word[], day: string): Word | undefined {
  if (!pool.length) return undefined
  let h = 0
  for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const anime = pool.filter((w) => w.anime)
  const list = anime.length ? anime : pool
  return list[h % list.length]
}
