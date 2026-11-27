import { describe, expect, it } from 'vitest'
import { NihongoDB, type SrsCard } from '../db/schema'
import { buildQueue, createCard, formatInterval, gradeCard, memoryStatus, nextInSession, previewIntervals, Rating, State } from './scheduler'
import { addVocab, newRemainingToday, recordReview, removeVocab, VOCAB_DECK } from './vocab'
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

  it('alternates new cards between your own words and the JLPT list', () => {
    const song = ['s1', 's2', 's3'].map((id, i) => createCard(VOCAB_DECK, 'word', id, T0 + 10 + i))
    const jlpt = ['j1', 'j2', 'j3'].map((id, i) => ({ ...createCard(VOCAB_DECK, 'word', id, T0 + i), priority: 1 }))
    expect(buildQueue([...jlpt, ...song], T0 + 100, 4).map((c) => c.itemId)).toEqual(['s1', 'j1', 's2', 'j2'])
    expect(buildQueue(jlpt, T0 + 100, 2).map((c) => c.itemId)).toEqual(['j1', 'j2'])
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
    expect(memoryStatus([review(3), review(30)])).toBe('learning') // a 3-day interval isn't "known" yet
    expect(memoryStatus([review(10), review(30)])).toBe('known')
    expect(memoryStatus([review(25), review(30)])).toBe('mature')
  })
})

describe('vocab deck', () => {
  it('adds words once and tags extra sources', async () => {
    const db = freshDb()
    const added = await addVocab(
      [
        { word: '名前', reading: 'なまえ', meaning: 'name', context: '名前を呼ぶ' },
        { word: 'すごい', reading: 'すごい', meaning: 'amazing' },
      ],
      'song:1',
      { contextSource: 'Lagu A' },
      db,
      T0,
    )
    expect(added).toBe(2)
    // one "word" card per word
    expect((await db.cards.toArray()).map((c) => c.cardType)).toEqual(['word', 'word'])
    expect(await addVocab([{ word: '名前', reading: 'なまえ', meaning: 'name' }], 'song:2', { level: 'N5' }, db, T0)).toBe(0)
    const merged = await db.vocab.get('名前|なまえ')
    expect(merged?.sources).toEqual(['song:1', 'song:2'])
    expect(merged?.level).toBe('N5')
    await removeVocab('名前|なまえ', db)
    expect(await db.cards.count()).toBe(1)
  })

  it('records reviews and counts new cards toward the daily limit', async () => {
    const db = freshDb()
    await addVocab([{ word: 'すごい', reading: 'すごい', meaning: 'amazing' }], 'song:1', {}, db, T0)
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

describe('JLPT lists', () => {
  it('match the declared counts, have unique entries, and are typeable', async () => {
    const { JLPT_COUNTS, JLPT_LEVELS, loadJlptLevel } = await import('../data/jlpt')
    const { tokenize } = await import('../lib/wordMatch')
    const keys = new Set<string>()
    let untypeable = 0
    for (const level of JLPT_LEVELS) {
      const words = await loadJlptLevel(level)
      expect(words.length, level).toBe(JLPT_COUNTS[level])
      for (const w of words) {
        const key = `${w.word}|${w.reading}`
        expect(keys.has(key), key).toBe(false)
        keys.add(key)
        expect(w.meaning.length).toBeGreaterThan(0)
        try {
          tokenize(w.reading)
        } catch {
          untypeable++
        }
      }
    }
    expect(untypeable).toBe(0)
  })

  it('starts levels in order and projects the finish date', async () => {
    const { jlptStats, levelToStart, projectN3, startJlptLevel } = await import('./jlpt')
    const db = freshDb()
    const { ensureSettings } = await import('../db/repo')
    const settings = await ensureSettings(db)
    const empty = jlptStats([], new Map())
    expect(levelToStart(settings, empty, false)).toBeUndefined()
    expect(levelToStart(settings, empty, true)).toBe('N5')

    const added = await startJlptLevel('N5', settings, db, T0)
    expect(added).toBe(713)
    const cards = await db.cards.toArray()
    expect(cards.every((c) => c.priority === 1)).toBe(true)
    const after = { ...settings, jlptStarted: ['N5'] }
    const byItem = new Map(cards.map((c) => [c.itemId, [c]]))
    const stats = jlptStats(await db.vocab.toArray(), byItem)
    expect(stats.N5.inDeck).toBe(713)
    expect(levelToStart(after, stats, true)).toBeUndefined() // N5 not 90% started yet

    // Pretend 90% of N5 has been reviewed → N4 is next
    const started = cards.map((c, i) => (i < 642 ? { ...c, state: State.Review } : c))
    const stats2 = jlptStats(await db.vocab.toArray(), new Map(started.map((c) => [c.itemId, [c]])))
    expect(levelToStart(after, stats2, true)).toBe('N4')

    const p = projectN3(stats2, { pace: 'normal' }, '2026-11-27')
    expect(p.remaining).toBe(713 - 642 + 661 + 2136)
    expect(p.days).toBe(Math.ceil(p.remaining / 14))
  })
})

describe('kanji', () => {
  it('has the declared counts per level, readings or meanings for every kanji, and N5 first', async () => {
    const { KANJI_COUNTS, loadKanji, formatKun } = await import('../data/kanji')
    const all = await loadKanji()
    for (const level of ['N5', 'N4', 'N3'] as const) expect(all.filter((k) => k.level === level).length, level).toBe(KANJI_COUNTS[level])
    expect(new Set(all.map((k) => k.char)).size).toBe(all.length)
    expect(all.every((k) => k.meanings.length > 0)).toBe(true)
    expect(all[0].level).toBe('N5')
    expect(all.filter((k) => k.examples.length > 0).length).toBeGreaterThan(all.length * 0.95)
    expect(formatKun('ひと.つ')).toBe('ひと(つ)')
    expect(formatKun('-び')).toBe('〜び')
  })

  it('starts kanji 4 days after the vocabulary level and requires 90% of the previous kanji level', async () => {
    const { kanjiLevelToStart } = await import('./kanji')
    const zero = { level: 'N5' as const, total: 79, started: 0, known: 0 }
    const stats = { N5: zero, N4: { ...zero, level: 'N4' as const, total: 166 }, N3: { ...zero, level: 'N3' as const, total: 367 } }
    const base = { jlptStarted: ['N5'], jlptStartedAt: { N5: '2026-11-27' }, kanjiStarted: [] as string[] }
    expect(kanjiLevelToStart({ ...base, jlptStarted: [] }, stats, '2026-12-10')).toBeUndefined()
    expect(kanjiLevelToStart(base, stats, '2026-11-30')).toBeUndefined()
    expect(kanjiLevelToStart(base, stats, '2026-12-01')).toBe('N5')
    const n4 = { jlptStarted: ['N5', 'N4'], jlptStartedAt: { N5: '2026-11-27', N4: '2027-03-01' }, kanjiStarted: ['N5'] }
    expect(kanjiLevelToStart(n4, stats, '2027-03-10')).toBeUndefined() // N5 kanji not 90% started
    expect(kanjiLevelToStart(n4, { ...stats, N5: { ...zero, started: 72 } }, '2027-03-10')).toBe('N4')
  })

  it('adds kanji cards once and counts new kanji separately from new words', async () => {
    const { startKanjiLevel, KANJI_DECK, newKanjiRemainingToday } = await import('./kanji')
    const db = freshDb()
    expect(await startKanjiLevel('N5', { kanjiStarted: [] }, db, T0)).toBe(79)
    expect(await startKanjiLevel('N5', { kanjiStarted: ['N5'] }, db, T0)).toBe(0)
    const card = (await db.cards.where('deck').equals(KANJI_DECK).toArray())[0]
    await recordReview(card, Rating.Good, 1000, db, T0)
    const day = (await db.daily.toArray())[0]
    expect(day.newKanji).toBe(1)
    expect(day.newCards).toBe(0)
    expect(newKanjiRemainingToday({ pace: 'normal' }, day)).toBe(2)
  })

  it('merges deck queues: due first by time, then new cards alternating', async () => {
    const { mergeQueues } = await import('./scheduler')
    const due = (id: string, t: number): SrsCard => ({ ...createCard(VOCAB_DECK, 'word', id, T0), state: State.Review, due: t })
    const fresh = (deck: string, id: string) => createCard(deck, 'x', id, T0)
    const q = mergeQueues([due('v1', 5), fresh('vocab', 'v2'), fresh('vocab', 'v3')], [due('k1', 3), fresh('kanji', 'k2')])
    expect(q.map((c) => c.itemId)).toEqual(['k1', 'v1', 'v2', 'k2', 'v3'])
  })
})

describe('grammar list', () => {
  it('has unique ids and points for every level', async () => {
    const { GRAMMAR, grammarLinks } = await import('../data/grammar')
    expect(new Set(GRAMMAR.map((g) => g.id)).size).toBe(GRAMMAR.length)
    for (const level of ['N5', 'N4', 'N3']) expect(GRAMMAR.filter((g) => g.level === level).length).toBeGreaterThan(50)
    expect(grammarLinks(GRAMMAR[0]).video).toContain('youtube.com/results')
  })
})
