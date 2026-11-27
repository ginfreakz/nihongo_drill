import { addToDaily } from '../db/repo'
import { db as defaultDb, type AppSettings, type DailyLog, type NihongoDB, type SrsCard, type VocabItem } from '../db/schema'
import { dayKey } from '../lib/day'
import { hasKanji } from '../lib/japanese/text'
import { createCard, gradeCard, NEW_PER_DAY, State, type Grade } from './scheduler'

export const VOCAB_DECK = 'vocab'

export type VocabCardType = 'reading' | 'meaning'

export interface NewVocab {
  word: string
  reading: string
  meaning: string
  context?: string
}

/** Card types for a word: words with kanji get a reading card (type the kana) and a meaning card. */
export function cardTypesFor(word: string): VocabCardType[] {
  return hasKanji(word) ? ['reading', 'meaning'] : ['meaning']
}

/**
 * Adds words to the vocabulary deck (or tags existing ones with the new source) and creates
 * their SRS cards. Returns how many words were new to the deck.
 */
export async function addVocab(items: NewVocab[], source: string, contextSource?: string, database: NihongoDB = defaultDb, now = Date.now()): Promise<number> {
  let added = 0
  await database.transaction('rw', database.vocab, database.cards, async () => {
    for (const [i, item] of items.entries()) {
      const id = `${item.word}|${item.reading}`
      const existing = await database.vocab.get(id)
      if (existing) {
        if (!existing.sources.includes(source)) await database.vocab.put({ ...existing, sources: [...existing.sources, source] })
        continue
      }
      const vocab: VocabItem = {
        id,
        word: item.word,
        reading: item.reading,
        meaning: item.meaning,
        sources: [source],
        context: item.context,
        contextSource,
        createdAt: now,
      }
      await database.vocab.put(vocab)
      // Stagger "due" by a millisecond so new cards keep the order they were added in.
      const cards = cardTypesFor(item.word).map((t) => createCard(VOCAB_DECK, t, id, now + i))
      await database.cards.bulkPut(cards)
      added++
    }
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
  await addToDaily({ reviews: 1, newCards: card.state === State.New ? 1 : 0 }, dayKey(now), database)
  return updated
}

export function newPerDay(settings: Pick<AppSettings, 'pace'>): number {
  return NEW_PER_DAY[settings.pace] ?? NEW_PER_DAY.normal
}

export function newRemainingToday(settings: Pick<AppSettings, 'pace'>, today: DailyLog): number {
  return Math.max(0, newPerDay(settings) - today.newCards)
}
