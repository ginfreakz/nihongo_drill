import { JLPT_COUNTS, JLPT_LEVELS, loadJlptLevel, type JlptLevel } from '../data/jlpt'
import { updateSettings } from '../db/repo'
import { db as defaultDb, type AppSettings, type NihongoDB, type SrsCard, type VocabItem } from '../db/schema'
import { addDays, dayKey, parseDay, monthShort } from '../lib/day'
import { memoryStatus, State } from './scheduler'
import { addVocab, newPerDay } from './vocab'

/** Share of a level's words that must have been started before the next level is added. */
export const NEXT_LEVEL_THRESHOLD = 0.9

/** Adds a JLPT level's words to the deck as new cards (in the JLPT lane, most frequent first). */
export async function startJlptLevel(level: JlptLevel, settings: Pick<AppSettings, 'jlptStarted' | 'jlptStartedAt'>, database: NihongoDB = defaultDb, now = Date.now()): Promise<number> {
  const words = await loadJlptLevel(level)
  const added = await addVocab(words, `jlpt:${level}`, { priority: 1, level }, database, now)
  const started = settings.jlptStarted ?? []
  if (!started.includes(level)) {
    await updateSettings({ jlptStarted: [...started, level], jlptStartedAt: { ...settings.jlptStartedAt, [level]: dayKey(now) } }, database)
  }
  return added
}

export interface LevelStats {
  level: JlptLevel
  total: number
  inDeck: number
  /** Words reviewed at least once */
  started: number
  /** Words that passed the learning phase */
  known: number
}

export function jlptStats(vocab: Iterable<VocabItem>, cardsByItem: Map<string, SrsCard[]>): Record<JlptLevel, LevelStats> {
  const out = Object.fromEntries(
    JLPT_LEVELS.map((l) => [l, { level: l, total: JLPT_COUNTS[l], inDeck: 0, started: 0, known: 0 }]),
  ) as Record<JlptLevel, LevelStats>
  for (const v of vocab) {
    const s = v.level ? out[v.level as JlptLevel] : undefined
    if (!s) continue
    s.inDeck++
    const cards = cardsByItem.get(v.id)
    if (!cards?.length) continue
    if (cards.some((c) => c.state !== State.New)) s.started++
    const m = memoryStatus(cards)
    if (m === 'known' || m === 'mature') s.known++
  }
  return out
}

/**
 * Which level should be added to the deck now, if any:
 * N5 once hiragana is mastered (like day 4 of the routine), the next level once 90% of the
 * previous one has been started.
 */
export function levelToStart(settings: Pick<AppSettings, 'jlptStarted'>, stats: Record<JlptLevel, LevelStats>, hiraganaDone: boolean): JlptLevel | undefined {
  const started = settings.jlptStarted ?? []
  for (const [i, level] of JLPT_LEVELS.entries()) {
    if (started.includes(level)) continue
    if (i === 0) return hiraganaDone ? level : undefined
    const prev = stats[JLPT_LEVELS[i - 1]]
    return started.includes(JLPT_LEVELS[i - 1]) && prev.started >= prev.total * NEXT_LEVEL_THRESHOLD ? level : undefined
  }
  return undefined
}

/** Rough date when every N5–N3 word will have been introduced at the current pace. */
export function projectN3(stats: Record<JlptLevel, LevelStats>, settings: Pick<AppSettings, 'pace'>, today: string): { remaining: number; days: number; label: string } {
  const remaining = JLPT_LEVELS.reduce((sum, l) => sum + Math.max(0, stats[l].total - stats[l].started), 0)
  const days = Math.ceil(remaining / newPerDay(settings))
  const d = parseDay(addDays(today, days))
  return { remaining, days, label: `${monthShort(d.getMonth())} ${d.getFullYear()}` }
}
