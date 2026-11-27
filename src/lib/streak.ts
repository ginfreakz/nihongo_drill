import type { DailyLog } from '../db/schema'
import { addDays } from './day'

/** A day counts toward the streak if any meaningful study happened. */
export function isActiveDay(log: DailyLog | undefined): boolean {
  if (!log) return false
  return log.kanaSeconds >= 120 || log.reviews > 0 || log.grammarVideos > 0 || log.immersionMinutes > 0
}

/**
 * Current streak in days. Today only adds to the streak once it is active;
 * an inactive today does not break a streak that ran through yesterday.
 */
export function currentStreak(logs: Map<string, DailyLog>, today: string): number {
  let day = isActiveDay(logs.get(today)) ? today : addDays(today, -1)
  let streak = 0
  while (isActiveDay(logs.get(day))) {
    streak++
    day = addDays(day, -1)
  }
  return streak
}

export function longestStreak(logs: Map<string, DailyLog>): number {
  const days = [...logs.values()].filter(isActiveDay).map((l) => l.date).sort()
  let best = 0
  let run = 0
  let prev: string | undefined
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}
