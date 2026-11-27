import { JLPT_LEVELS, type JlptLevel } from '../data/jlpt'
import { KANJI_COUNTS, loadKanji } from '../data/kanji'
import { updateSettings } from '../db/repo'
import { db as defaultDb, type AppSettings, type DailyLog, type NihongoDB, type SrsCard } from '../db/schema'
import { diffDays } from '../lib/day'
import { NEXT_LEVEL_THRESHOLD } from './jlpt'
import { createCard, memoryStatus, NEW_KANJI_PER_DAY, State } from './scheduler'

export const KANJI_DECK = 'kanji'

/** Kanji for a level start this many days after its vocabulary (routine: vocab on day 4, kanji on day 8). */
export const KANJI_LAG_DAYS = 4

/** Adds a level's kanji to the kanji deck (most common first). Returns how many cards were created. */
export async function startKanjiLevel(
  level: JlptLevel,
  settings: Pick<AppSettings, 'kanjiStarted'>,
  database: NihongoDB = defaultDb,
  now = Date.now(),
): Promise<number> {
  const entries = (await loadKanji()).filter((k) => k.level === level)
  const cards = entries.map((k, i) => createCard(KANJI_DECK, 'kanji', k.char, now + i))
  let added = 0
  await database.transaction('rw', database.cards, async () => {
    const existing = await database.cards.bulkGet(cards.map((c) => c.id))
    const fresh = cards.filter((_, i) => !existing[i])
    await database.cards.bulkPut(fresh)
    added = fresh.length
  })
  const started = settings.kanjiStarted ?? []
  if (!started.includes(level)) await updateSettings({ kanjiStarted: [...started, level] }, database)
  return added
}

export interface KanjiLevelStats {
  level: JlptLevel
  total: number
  started: number
  known: number
}

export function kanjiStats(cards: SrsCard[], levelOf: Map<string, JlptLevel>): Record<JlptLevel, KanjiLevelStats> {
  const out = Object.fromEntries(JLPT_LEVELS.map((l) => [l, { level: l, total: KANJI_COUNTS[l], started: 0, known: 0 }])) as Record<
    JlptLevel,
    KanjiLevelStats
  >
  for (const c of cards) {
    if (c.deck !== KANJI_DECK) continue
    const s = out[levelOf.get(c.itemId) as JlptLevel]
    if (!s) continue
    if (c.state !== State.New) s.started++
    const m = memoryStatus([c])
    if (m === 'known' || m === 'mature') s.known++
  }
  return out
}

/**
 * Which kanji level should start now: its vocabulary level must have started at least
 * KANJI_LAG_DAYS ago, and 90% of the previous kanji level must have been started.
 */
export function kanjiLevelToStart(
  settings: Pick<AppSettings, 'jlptStarted' | 'jlptStartedAt' | 'kanjiStarted'>,
  stats: Record<JlptLevel, KanjiLevelStats>,
  today: string,
): JlptLevel | undefined {
  const started = settings.kanjiStarted ?? []
  for (const [i, level] of JLPT_LEVELS.entries()) {
    if (started.includes(level)) continue
    if (!(settings.jlptStarted ?? []).includes(level)) return undefined
    const since = settings.jlptStartedAt?.[level]
    // Levels started before this setting existed have no date; treat them as long enough ago.
    if (since && diffDays(since, today) < KANJI_LAG_DAYS) return undefined
    if (i > 0) {
      const prev = stats[JLPT_LEVELS[i - 1]]
      if (!started.includes(JLPT_LEVELS[i - 1]) || prev.started < prev.total * NEXT_LEVEL_THRESHOLD) return undefined
    }
    return level
  }
  return undefined
}

export function newKanjiPerDay(settings: Pick<AppSettings, 'pace'>): number {
  return NEW_KANJI_PER_DAY[settings.pace] ?? NEW_KANJI_PER_DAY.normal
}

export function newKanjiRemainingToday(settings: Pick<AppSettings, 'pace'>, today: DailyLog): number {
  return Math.max(0, newKanjiPerDay(settings) - (today.newKanji ?? 0))
}
