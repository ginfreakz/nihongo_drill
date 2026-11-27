import { describe, expect, it } from 'vitest'
import { NihongoDB, type SrsCard } from '../db/schema'
import { buildQueue, createCard, formatInterval, gradeCard, memoryStatus, nextInSession, previewIntervals, Rating, State } from './scheduler'
import { addVocab, cardTypesFor, newRemainingToday, recordReview, removeVocab, VOCAB_DECK } from './vocab'
import { emptyDaily } from '../db/repo'

let n = 0
const freshDb = () => new NihongoDB(`srs-test-${Date.now()}-${n++}`)
const T0 = new Date(2026, 10, 27, 9, 0).getTime()
const MIN = 60_000
const DAY = 86_400_000

describe('scheduler', () => {
  it('uses a 10-minute learning step for new cards', () => {
    const c = createCard(VOCAB_DECK, 'meaning', 'x', T0)
    const iv = previewIntervals(c, T0)
    expect(iv[Rating.Again]).toBeLessThanOrEqual(10 * MIN)
    expect(iv[Rating.Easy]).toBeGreaterThanOrEqual(DAY)
    const again = gradeCard(c, Rating.Again, T0)
    expect(again.state).toBe(State.Learning)
    expect(again.due - T0).toBeLessThanOrEqual(10 * MIN)
  })

  it('graduates a card after a good answer on the learning step', () => {
    let c = createCard(VOCAB_DECK, 'meaning', 'x', T0)
    c = gradeCard(c, Rating.Good, T0)
    c = gradeCard(c, Rating.Good, c.due)
    expect(c.state).toBe(State.Review)
    expect(c.due - T0).toBeGreaterThanOrEqual(DAY)
  })

  it('formats intervals in Indonesian', () => {
    expect(formatInterval(10 * MIN)).toBe('10 mnt')
    expect(formatInterval(3 * DAY)).toBe('3 hr')
    expect(formatInterval(45 * DAY)).toBe('1,5 bln')
  })

  it('puts due reviews before new cards and respects the new-card limit', () => {
    const review: SrsCard = { ...createCard(VOCAB_DECK, 'meaning', 'old', T0 - 5 * DAY), state: State.Review, due: T0 - MIN }
    const notDue: SrsCard = { ...createCard(VOCAB_DECK, 'meaning', 'later', T0), state: State.Review, due: T0 + DAY }
    const news = ['a', 'b', 'c'].map((id, i) => createCard(VOCAB_DECK, 'meaning', id, T0 + i))
    const q = buildQueue([...news, notDue, review], T0, 2)
    expect(q.map((c) => c.itemId)).toEqual(['old', 'a', 'b'])
  })

  it('introduces only one new card per word at a time', () => {
    const cards = [createCard(VOCAB_DECK, 'reading', 'w', T0), createCard(VOCAB_DECK, 'meaning', 'w', T0 + 1), createCard(VOCAB_DECK, 'meaning', 'v', T0 + 2)]
    expect(buildQueue(cards, T0, 10).map((c) => c.id)).toEqual([cards[0].id, cards[2].id])
  })

  it('shows learning cards a little early when nothing else is left', () => {
    const learning: SrsCard = { ...createCard(VOCAB_DECK, 'meaning', 'l', T0), state: State.Learning, due: T0 + 5 * MIN }
    expect(nextInSession([learning], T0)?.id).toBe(learning.id)
    const far: SrsCard = { ...learning, due: T0 + 60 * MIN }
    expect(nextInSession([far], T0)).toBeUndefined()
  })

  it('derives memory status from all of a word’s cards', () => {
    const review = (days: number): SrsCard => ({ ...createCard(VOCAB_DECK, 'meaning', 'x', T0), state: State.Review, scheduled_days: days })
    expect(memoryStatus(undefined)).toBe('new')
    expect(memoryStatus([review(3), { ...review(3), state: State.Learning }])).toBe('learning')
    expect(memoryStatus([review(3), review(30)])).toBe('known')
    expect(memoryStatus([review(25), review(30)])).toBe('mature')
  })
})

describe('vocab deck', () => {
  it('creates reading + meaning cards for kanji words and only meaning for kana words', () => {
    expect(cardTypesFor('名前')).toEqual(['reading', 'meaning'])
    expect(cardTypesFor('すごい')).toEqual(['meaning'])
  })

  it('adds words once and tags extra sources', async () => {
    const db = freshDb()
    const added = await addVocab(
      [
        { word: '名前', reading: 'なまえ', meaning: 'name', context: '名前を呼ぶ' },
        { word: 'すごい', reading: 'すごい', meaning: 'amazing' },
      ],
      'song:1',
      'Lagu A',
      db,
      T0,
    )
    expect(added).toBe(2)
    expect(await db.cards.count()).toBe(3)
    expect(await addVocab([{ word: '名前', reading: 'なまえ', meaning: 'name' }], 'song:2', 'Lagu B', db, T0)).toBe(0)
    expect((await db.vocab.get('名前|なまえ'))?.sources).toEqual(['song:1', 'song:2'])
    await removeVocab('名前|なまえ', db)
    expect(await db.cards.count()).toBe(1)
  })

  it('records reviews and counts new cards toward the daily limit', async () => {
    const db = freshDb()
    await addVocab([{ word: 'すごい', reading: 'すごい', meaning: 'amazing' }], 'song:1', undefined, db, T0)
    const [card] = await db.cards.toArray()
    const updated = await recordReview(card, Rating.Good, 1200, db, T0)
    expect(updated.state).not.toBe(State.New)
    expect(await db.reviewLogs.count()).toBe(1)
    const day = (await db.daily.toArray())[0]
    expect(day.reviews).toBe(1)
    expect(day.newCards).toBe(1)
    expect(newRemainingToday({ pace: 'normal' }, day)).toBe(13)
    expect(newRemainingToday({ pace: 'normal' }, emptyDaily('x'))).toBe(14)
  })
})
