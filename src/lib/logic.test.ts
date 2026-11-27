import { describe, expect, it } from 'vitest'
import { GROUP_BY_ID, KANA_BY_ID, KANA_GROUPS, KANA_ITEMS, toKatakana } from '../data/kana'
import type { DailyLog, KanaStat } from '../db/schema'
import { emptyDaily } from '../db/repo'
import { addDays, dayKey, diffDays } from './day'
import { matchRomaji } from './kanaMatch'
import {
  MIN_ATTEMPTS,
  groupMastery,
  isHiraganaDone,
  kanaGoalMinutes,
  nextUnlockCount,
  pickNext,
  recordAttempt,
  RECENT_LIMIT,
} from './kanaProgress'
import { currentStreak, longestStreak } from './streak'

describe('kana data', () => {
  it('has unique ids and 15 hiragana + 16 katakana groups', () => {
    expect(new Set(KANA_ITEMS.map((k) => k.id)).size).toBe(KANA_ITEMS.length)
    expect(KANA_GROUPS.filter((g) => g.script === 'hiragana')).toHaveLength(15)
    expect(KANA_GROUPS.filter((g) => g.script === 'katakana')).toHaveLength(16)
  })

  it('contains all 46 basic hiragana', () => {
    const basic = KANA_GROUPS.filter((g) => g.script === 'hiragana').slice(0, 10).flatMap((g) => g.items)
    expect(basic).toHaveLength(46)
  })

  it('converts hiragana to katakana', () => {
    expect(toKatakana('しゃ')).toBe('シャ')
    expect(KANA_BY_ID.get('ツ')?.romaji).toEqual(['tsu', 'tu'])
  })
})

describe('matchRomaji', () => {
  it('accepts canonical and alternative spellings', () => {
    expect(matchRomaji('shi', ['shi', 'si'])).toBe('exact')
    expect(matchRomaji('si', ['shi', 'si'])).toBe('exact')
    expect(matchRomaji('SHI ', ['shi', 'si'])).toBe('exact')
  })

  it('reports partial and wrong input', () => {
    expect(matchRomaji('s', ['shi', 'si'])).toBe('partial')
    expect(matchRomaji('sh', ['shi', 'si'])).toBe('partial')
    expect(matchRomaji('sa', ['shi', 'si'])).toBe('wrong')
    expect(matchRomaji('', ['a'])).toBe('empty')
  })

  it('treats "n" for ん as ambiguous because "nn" is also valid', () => {
    expect(matchRomaji('n', ['n', 'nn'])).toBe('exact-ambiguous')
    expect(matchRomaji('nn', ['n', 'nn'])).toBe('exact')
  })

  it('accepts "o" for を', () => {
    expect(matchRomaji('o', KANA_BY_ID.get('を')!.romaji)).toBe('exact')
  })
})

describe('day keys', () => {
  it('rolls over at 04:00', () => {
    expect(dayKey(new Date(2026, 10, 27, 3, 59))).toBe('2026-11-26')
    expect(dayKey(new Date(2026, 10, 27, 4, 0))).toBe('2026-11-27')
  })

  it('adds and diffs days across months', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
    expect(diffDays('2026-11-27', '2026-12-04')).toBe(7)
  })
})

function statWith(id: string, attempts: { ok: boolean; ms: number }[]): KanaStat {
  let s: KanaStat | undefined
  for (const a of attempts) s = recordAttempt(s, id, 'typing', a.ok, a.ms, 0)
  return s!
}

describe('kana progress', () => {
  const groupA = GROUP_BY_ID.get('h:a')!

  it('caps stored attempts and counts totals', () => {
    const s = statWith('あ', Array.from({ length: 30 }, () => ({ ok: true, ms: 800 })))
    expect(s.typing).toHaveLength(RECENT_LIMIT)
    expect(s.typingTotal).toBe(30)
  })

  it('unlocks the next group only when accurate, fast and practiced enough', () => {
    const fast = new Map(groupA.items.map((i) => [i.id, statWith(i.id, Array.from({ length: MIN_ATTEMPTS }, () => ({ ok: true, ms: 900 })))]))
    expect(groupMastery(groupA, fast).ready).toBe(true)
    expect(nextUnlockCount({ kanaUnlocked: 1 }, fast)).toBe(2)

    const slow = new Map(groupA.items.map((i) => [i.id, statWith(i.id, Array.from({ length: MIN_ATTEMPTS }, () => ({ ok: true, ms: 2500 })))]))
    expect(nextUnlockCount({ kanaUnlocked: 1 }, slow)).toBe(1)

    const tooFew = new Map(groupA.items.map((i) => [i.id, statWith(i.id, [{ ok: true, ms: 500 }])]))
    expect(nextUnlockCount({ kanaUnlocked: 1 }, tooFew)).toBe(1)

    const sloppy = new Map(
      groupA.items.map((i) => [i.id, statWith(i.id, [...Array.from({ length: 4 }, () => ({ ok: true, ms: 800 })), { ok: false, ms: 800 }])]),
    )
    expect(nextUnlockCount({ kanaUnlocked: 1 }, sloppy)).toBe(1)
  })

  it('marks hiragana done once katakana starts', () => {
    expect(isHiraganaDone({ kanaUnlocked: 15 })).toBe(false)
    expect(isHiraganaDone({ kanaUnlocked: 16 })).toBe(true)
  })

  it('follows the routine for the daily kana goal', () => {
    const s = { kanaMinutes: 'auto' as const, startDate: '2026-11-27' }
    expect(kanaGoalMinutes(s, '2026-11-27')).toBe(10)
    expect(kanaGoalMinutes(s, '2026-12-02')).toBe(10) // day 6
    expect(kanaGoalMinutes(s, '2026-12-03')).toBe(5) // day 7
    expect(kanaGoalMinutes({ kanaMinutes: 15, startDate: '2026-11-27' }, '2026-12-03')).toBe(15)
  })

  it('prefers weak kana and avoids immediate repeats', () => {
    const pool = groupA.items
    const stats = new Map<string, KanaStat>()
    for (const i of pool) stats.set(i.id, statWith(i.id, Array.from({ length: 10 }, () => ({ ok: true, ms: 700 }))))
    stats.set('え', statWith('え', Array.from({ length: 10 }, (_, k) => ({ ok: k % 2 === 0, ms: 3000 }))))
    const counts = new Map<string, number>()
    let seed = 1
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let n = 0; n < 2000; n++) {
      const item = pickNext(pool, stats, { recent: [], rng, targetMsFor: () => 1500 })
      counts.set(item.id, (counts.get(item.id) ?? 0) + 1)
    }
    expect(counts.get('え')!).toBeGreaterThan(counts.get('あ')! * 3)

    for (let n = 0; n < 50; n++) {
      expect(pickNext(pool, stats, { recent: ['え'], rng, targetMsFor: () => 1500 }).id).not.toBe('え')
    }
  })
})

describe('streak', () => {
  const active = (date: string): DailyLog => ({ ...emptyDaily(date), kanaSeconds: 300 })

  it('counts consecutive active days and tolerates an unfinished today', () => {
    const logs = new Map([['2026-11-24', active('2026-11-24')], ['2026-11-25', active('2026-11-25')], ['2026-11-26', active('2026-11-26')]])
    expect(currentStreak(logs, '2026-11-27')).toBe(3)
    logs.set('2026-11-27', active('2026-11-27'))
    expect(currentStreak(logs, '2026-11-27')).toBe(4)
    expect(currentStreak(logs, '2026-11-29')).toBe(0)
    expect(longestStreak(logs)).toBe(4)
  })

  it('ignores tiny sessions', () => {
    const logs = new Map([['2026-11-27', { ...emptyDaily('2026-11-27'), kanaSeconds: 30 }]])
    expect(currentStreak(logs, '2026-11-27')).toBe(0)
  })
})
