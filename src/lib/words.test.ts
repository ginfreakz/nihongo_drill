import { describe, expect, it } from 'vitest'
import { KANA_GROUPS, KANA_ITEMS } from '../data/kana'
import { getMnemonic, MNEMONIC_KANA } from '../data/mnemonics'
import { WORDS } from '../data/words'
import { displayRomaji, matchWord, readableWords, requiredKana, tokenize, WORD_BY_KANA } from './wordMatch'
import { availableWords, isWordKnown, pickWord, recordWordAttempt, wordOfTheDay } from './wordProgress'

describe('word data', () => {
  it('has unique words that can all be tokenized', () => {
    expect(new Set(WORDS.map((w) => w.kana)).size).toBe(WORDS.length)
    for (const w of WORDS) expect(() => tokenize(w.kana), w.kana).not.toThrow()
  })

  it('makes every word readable once all kana are unlocked', () => {
    expect(availableWords({ kanaUnlocked: KANA_GROUPS.length })).toHaveLength(WORDS.length)
  })

  it('offers a handful of words after only the first group', () => {
    const early = availableWords({ kanaUnlocked: 1 }).map((w) => w.kana)
    expect(early).toEqual(expect.arrayContaining(['あい', 'いい', 'うえ', 'あおい']))
    expect(early.every((w) => /^[あいうえお]+$/.test(w))).toBe(true)
  })
})

describe('mnemonics', () => {
  it('covers every kana in the drill', () => {
    for (const k of KANA_ITEMS) expect(getMnemonic(k.kana), k.kana).toBeDefined()
  })

  it('uses example words that exist and contain the kana', () => {
    for (const kana of MNEMONIC_KANA) {
      const m = getMnemonic(kana)!
      if (!m.word) continue
      expect(WORD_BY_KANA.has(m.word), `${kana} → ${m.word}`).toBe(true)
      expect(m.word.includes(kana), `${kana} → ${m.word}`).toBe(true)
    }
  })

  it('derives dakuten and yōon hints from the base kana', () => {
    expect(getMnemonic('が')!.hint).toContain('か')
    expect(getMnemonic('ぱ')!.hint).toContain('h → p')
    expect(getMnemonic('しゃ')!.hint).toContain('sha')
    expect(getMnemonic('ファ')!.hint).toContain('fa')
  })
})

describe('matchWord', () => {
  const ok = (input: string, word: string) => matchWord(input, word).result

  it('accepts canonical and alternative romaji', () => {
    expect(ok('sugoi', 'すごい')).toBe('exact')
    expect(ok('arigatou', 'ありがとう')).toBe('exact')
    expect(ok('tomodati', 'ともだち')).toBe('exact')
    expect(ok('tomodachi', 'ともだち')).toBe('exact')
  })

  it('handles small tsu', () => {
    expect(ok('chotto', 'ちょっと')).toBe('exact')
    expect(ok('tyotto', 'ちょっと')).toBe('exact')
    expect(ok('robotto', 'ロボット')).toBe('exact')
    expect(ok('chekku', 'チェック')).toBe('exact')
    expect(ok('ganbatte', 'がんばって')).toBe('exact')
  })

  it('handles the long vowel mark with a vowel or dash', () => {
    expect(ok('raamen', 'ラーメン')).toMatch(/^exact/) // final ン may still become "nn"
    expect(ok('ra-menn', 'ラーメン')).toBe('exact')
    expect(ok('paatii', 'パーティー')).toBe('exact')
    expect(ok('pa-thi-', 'パーティー')).toBe('exact')
  })

  it('handles ん in the middle and at the end', () => {
    expect(ok('minna', 'みんな')).toBe('exact')
    expect(ok('minnna', 'みんな')).toBe('exact')
    expect(ok('senpai', 'せんぱい')).toBe('exact')
    expect(ok('sennpai', 'せんぱい')).toBe('exact')
    expect(ok('mochiron', 'もちろん')).toBe('exact-ambiguous')
    expect(ok('mochironn', 'もちろん')).toBe('exact')
  })

  it('reports partial input and mistakes', () => {
    expect(ok('sug', 'すごい')).toBe('partial')
    expect(ok('suka', 'すごい')).toBe('wrong')
    expect(ok('', 'すごい')).toBe('empty')
  })

  it('renders an IME-style preview', () => {
    expect(matchWord('sug', 'すごい').preview).toBe('すg')
    expect(matchWord('cho', 'ちょっと').preview).toBe('ちょ')
  })

  it('shows readable romaji', () => {
    expect(displayRomaji('ありがとう')).toBe('arigatou')
    expect(displayRomaji('ラーメン')).toBe('raamen')
    expect(displayRomaji('ちょっと')).toBe('chotto')
  })

  it('lists the kana a word needs, including small tsu', () => {
    expect([...requiredKana('ちょっと')].sort()).toEqual(['ちょ', 'つ', 'と'].sort())
    expect(readableWords(new Set(['あ', 'い']), [{ kana: 'あい', meaning: '' }, { kana: 'あう', meaning: '' }])).toHaveLength(1)
  })
})

describe('word progress', () => {
  it('marks a word as known after three correct answers in a row', () => {
    let s = recordWordAttempt(undefined, 'すごい', true, 1000, 0)
    s = recordWordAttempt(s, 'すごい', false, 1000, 0)
    s = recordWordAttempt(s, 'すごい', true, 1000, 0)
    s = recordWordAttempt(s, 'すごい', true, 1000, 0)
    expect(isWordKnown(s)).toBe(false)
    s = recordWordAttempt(s, 'すごい', true, 1000, 0)
    expect(isWordKnown(s)).toBe(true)
  })

  it('avoids repeating recent words', () => {
    const pool = WORDS.slice(0, 10)
    for (let i = 0; i < 30; i++) {
      expect(pickWord(pool, new Map(), [pool[0].kana]).kana).not.toBe(pool[0].kana)
    }
  })

  it('picks a stable word of the day', () => {
    expect(wordOfTheDay(WORDS, '2026-11-27')).toBe(wordOfTheDay(WORDS, '2026-11-27'))
    expect(wordOfTheDay([], '2026-11-27')).toBeUndefined()
  })
})
