import { addToDaily } from '../db/repo'
import { db as defaultDb, type AppSettings, type DailyLog, type NihongoDB, type SrsCard, type VocabItem } from '../db/schema'
import { dayKey } from '../lib/day'
import { createCard, gradeCard, NEW_PER_DAY, State, type Grade } from './scheduler'

export const VOCAB_DECK = 'vocab'

/**
 * Card types. New words get a single "word" card: type the reading (muscle memory), then judge
 * whether you remembered the meaning. "reading"/"meaning" are the older split cards, still reviewable.
 */
export type VocabCardType = 'word' | 'reading' | 'meaning'

export interface NewVocab {
  word: string
  reading: string
  meaning: string
  context?: string
  note?: string
}

export interface AddVocabOptions {
  contextSource?: string
  /** New-card lane: 0 = your own words (default), 1 = JLPT list */
  priority?: number
  level?: string
}

/**
 * Adds words to the vocabulary deck (or tags existing ones with the new source/level) and creates
 * their SRS cards. Returns how many words were new to the deck.
 */
export async function addVocab(
  items: NewVocab[],
  source: string,
  opts: AddVocabOptions = {},
  database: NihongoDB = defaultDb,
  now = Date.now(),
): Promise<number> {
  const ids = items.map((it) => `${it.word}|${it.reading}`)
  let added = 0
  await database.transaction('rw', database.vocab, database.cards, async () => {
    const existing = await database.vocab.bulkGet(ids)
    const toPut: VocabItem[] = []
    const cards: SrsCard[] = []
    const seen = new Set<string>()
    items.forEach((item, i) => {
      const id = ids[i]
      if (seen.has(id)) return
      seen.add(id)
      const old = existing[i]
      if (old) {
        const sources = old.sources.includes(source) ? old.sources : [...old.sources, source]
        if (sources !== old.sources || (opts.level && !old.level)) toPut.push({ ...old, sources, level: old.level ?? opts.level, note: old.note ?? item.note })
        return
      }
      toPut.push({
        id,
        word: item.word,
        reading: item.reading,
        meaning: item.meaning,
        sources: [source],
        context: item.context,
        contextSource: opts.contextSource,
        level: opts.level,
        note: item.note,
        createdAt: now,
      })
      // Stagger "due" by a millisecond so new cards keep the order they were added in.
      cards.push({ ...createCard(VOCAB_DECK, 'word', id, now + i), priority: opts.priority ?? 0 })
      added++
    })
    await database.vocab.bulkPut(toPut)
    await database.cards.bulkPut(cards)
  })
  return added
}

export async function updateVocabMeaning(id: string, meaning: string, database: NihongoDB = defaultDb): Promise<void> {
  await database.vocab.update(id, { meaning })
}

/** Removes a word and its cards from the deck. */
export async function removeVocab(id: string, database: NihongoDB = defaultDb): Promise<void> {
  await database.transaction('rw', database.vocab, database.cards, async () => {
    await database.vocab.delete(id)
    await database.cards.where('itemId').equals(id).delete()
  })
}

/** Saves a review: updates the card, logs it, and counts it in today's activity. */
export async function recordReview(card: SrsCard, grade: Grade, ms: number, database: NihongoDB = defaultDb, now = Date.now()): Promise<SrsCard> {
  const updated = gradeCard(card, grade, now)
  await database.transaction('rw', database.cards, database.reviewLogs, async () => {
    await database.cards.put(updated)
    await database.reviewLogs.add({ cardId: card.id, ts: now, rating: grade, ms: Math.round(ms) })
  })
  const isNew = card.state === State.New ? 1 : 0
  await addToDaily(card.deck === 'kanji' ? { reviews: 1, newKanji: isNew } : { reviews: 1, newCards: isNew }, dayKey(now), database)
  return updated
}

export function newPerDay(settings: Pick<AppSettings, 'pace'>): number {
  return NEW_PER_DAY[settings.pace] ?? NEW_PER_DAY.normal
}

export function newRemainingToday(settings: Pick<AppSettings, 'pace'>, today: DailyLog): number {
  return Math.max(0, newPerDay(settings) - today.newCards)
}
