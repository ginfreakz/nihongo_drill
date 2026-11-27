import { HIRAGANA_GROUP_COUNT, KANA_GROUPS, type KanaGroup, type KanaItem } from '../data/kana'
import type { AppSettings, Attempt, KanaStat } from '../db/schema'
import { diffDays } from './day'

/** How many recent attempts are kept per kana and mode. */
export const RECENT_LIMIT = 20
/** How many recent attempts are used to judge mastery. */
export const MASTERY_WINDOW = 10
/** Minimum recent attempts per kana before a group can count as mastered. */
export const MIN_ATTEMPTS = 5
export const MASTERY_ACCURACY = 0.95
/** Response times above this are capped (user was probably distracted). */
export const MAX_COUNTED_MS = 10_000

export type SkillLevel = 'new' | 'weak' | 'learning' | 'good' | 'mastered'

export interface Skill {
  attempts: number
  accuracy: number
  avgMs: number
  level: SkillLevel
}

function avg(nums: number[]): number {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0
}

export function summarize(attempts: Attempt[]): { attempts: number; accuracy: number; avgMs: number } {
  const recent = attempts.slice(-MASTERY_WINDOW)
  const correct = recent.filter((a) => a.ok)
  return {
    attempts: recent.length,
    accuracy: recent.length ? correct.length / recent.length : 0,
    avgMs: avg(correct.map((a) => a.ms)),
  }
}

export function itemSkill(stat: KanaStat | undefined, targetMs: number): Skill {
  if (!stat || stat.typing.length === 0) return { attempts: 0, accuracy: 0, avgMs: 0, level: 'new' }
  const s = summarize(stat.typing)
  let level: SkillLevel
  if (s.accuracy < 0.7) level = 'weak'
  else if (s.attempts >= MIN_ATTEMPTS && s.accuracy >= MASTERY_ACCURACY && s.avgMs <= targetMs) level = 'mastered'
  else if (s.accuracy >= 0.9 && s.avgMs <= targetMs * 1.6) level = 'good'
  else level = 'learning'
  return { ...s, level }
}

export interface GroupMastery {
  ready: boolean
  accuracy: number
  avgMs: number
  /** Lowest number of recent attempts among the group's kana */
  minAttempts: number
  targetMs: number
}

export function groupMastery(group: KanaGroup, stats: Map<string, KanaStat>): GroupMastery {
  const all: Attempt[] = []
  let minAttempts = Infinity
  for (const item of group.items) {
    const recent = (stats.get(item.id)?.typing ?? []).slice(-MASTERY_WINDOW)
    minAttempts = Math.min(minAttempts, recent.length)
    all.push(...recent)
  }
  const correct = all.filter((a) => a.ok)
  const accuracy = all.length ? correct.length / all.length : 0
  const avgMs = avg(correct.map((a) => a.ms))
  const ready =
    minAttempts >= MIN_ATTEMPTS && accuracy >= MASTERY_ACCURACY && avgMs > 0 && avgMs <= group.targetMs
  return { ready, accuracy, avgMs, minAttempts: Number.isFinite(minAttempts) ? minAttempts : 0, targetMs: group.targetMs }
}

export function unlockedGroups(settings: Pick<AppSettings, 'kanaUnlocked'>): KanaGroup[] {
  return KANA_GROUPS.slice(0, Math.max(1, settings.kanaUnlocked))
}

/** The newest unlocked group (the one currently being learned). */
export function currentGroup(settings: Pick<AppSettings, 'kanaUnlocked'>): KanaGroup {
  const groups = unlockedGroups(settings)
  return groups[groups.length - 1]
}

/**
 * Returns the new unlocked count if the newest group is mastered and a next group exists,
 * otherwise the current count.
 */
export function nextUnlockCount(settings: Pick<AppSettings, 'kanaUnlocked'>, stats: Map<string, KanaStat>): number {
  const count = Math.max(1, settings.kanaUnlocked)
  if (count >= KANA_GROUPS.length) return count
  return groupMastery(KANA_GROUPS[count - 1], stats).ready ? count + 1 : count
}

/** Hiragana counts as finished once the first katakana group is unlocked (= last hiragana group mastered). */
export function isHiraganaDone(settings: Pick<AppSettings, 'kanaUnlocked'>): boolean {
  return settings.kanaUnlocked > HIRAGANA_GROUP_COUNT
}

export function isAllKanaUnlocked(settings: Pick<AppSettings, 'kanaUnlocked'>): boolean {
  return settings.kanaUnlocked >= KANA_GROUPS.length
}

/** Daily kana drill goal in minutes. "auto" follows the routine: 10 min for the first 6 days, then 5. */
export function kanaGoalMinutes(settings: Pick<AppSettings, 'kanaMinutes' | 'startDate'>, today: string): number {
  if (settings.kanaMinutes !== 'auto') return settings.kanaMinutes
  return diffDays(settings.startDate, today) < 6 ? 10 : 5
}

/** Returns an updated copy of the stat with a new attempt recorded. */
export function recordAttempt(
  stat: KanaStat | undefined,
  id: string,
  mode: 'typing' | 'listen',
  ok: boolean,
  ms: number,
  now: number,
): KanaStat {
  const base: KanaStat = stat ?? {
    id,
    typing: [],
    listen: [],
    typingTotal: 0,
    typingCorrect: 0,
    listenTotal: 0,
    listenCorrect: 0,
    lastSeen: now,
  }
  const attempt: Attempt = { ok, ms: Math.min(Math.round(ms), MAX_COUNTED_MS), t: now }
  const next: KanaStat = { ...base, lastSeen: now }
  if (mode === 'typing') {
    next.typing = [...base.typing, attempt].slice(-RECENT_LIMIT)
    next.typingTotal = base.typingTotal + 1
    next.typingCorrect = base.typingCorrect + (ok ? 1 : 0)
  } else {
    next.listen = [...base.listen, attempt].slice(-RECENT_LIMIT)
    next.listenTotal = base.listenTotal + 1
    next.listenCorrect = base.listenCorrect + (ok ? 1 : 0)
  }
  return next
}

/**
 * Weight for adaptive selection: slow, error-prone and new kana show up more often.
 */
export function itemWeight(stat: KanaStat | undefined, targetMs: number, isNewestGroup: boolean, mode: 'typing' | 'listen' = 'typing'): number {
  const attempts = stat ? (mode === 'typing' ? stat.typing : stat.listen) : []
  let w: number
  if (attempts.length === 0) {
    w = 3
  } else {
    const s = summarize(attempts)
    const slowness = s.avgMs > 0 ? Math.min(2, Math.max(0, (s.avgMs - targetMs) / targetMs)) : 1
    w = 1 + (1 - s.accuracy) * 6 + slowness * 2 + (s.attempts < MIN_ATTEMPTS ? 1.5 : 0)
  }
  if (isNewestGroup) w *= 1.5
  return w
}

export interface PickOptions {
  /** Ids shown most recently (newest last); these are avoided to prevent immediate repeats. */
  recent: string[]
  newestGroupId?: string
  mode?: 'typing' | 'listen'
  rng?: () => number
  targetMsFor: (item: KanaItem) => number
}

export function pickNext(pool: KanaItem[], stats: Map<string, KanaStat>, opts: PickOptions): KanaItem {
  const rng = opts.rng ?? Math.random
  const avoid = new Set(opts.recent.slice(-Math.min(3, Math.max(0, pool.length - 2))))
  const candidates = pool.filter((i) => !avoid.has(i.id))
  const list = candidates.length ? candidates : pool
  const weights = list.map((i) =>
    itemWeight(stats.get(i.id), opts.targetMsFor(i), i.groupId === opts.newestGroupId, opts.mode),
  )
  const total = weights.reduce((a, b) => a + b, 0)
  let r = rng() * total
  for (let i = 0; i < list.length; i++) {
    r -= weights[i]
    if (r <= 0) return list[i]
  }
  return list[list.length - 1]
}
