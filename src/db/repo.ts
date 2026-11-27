import { dayKey } from '../lib/day'
import { db, type AppSettings, type DailyLog, type KanaStat, type WordStat } from './schema'

export function defaultSettings(today = dayKey()): AppSettings {
  return {
    key: 'app',
    startDate: today,
    kanaUnlocked: 1,
    kanaMinutes: 'auto',
    grammarGoal: 3,
    immersionGoal: 25,
    pace: 'normal',
    ttsRate: 0.9,
    autoSpeak: true,
    records: {},
    jlptStarted: [],
    jlptStartedAt: {},
    kanjiStarted: [],
  }
}

/** Creates default settings on first launch and fills in fields added in later versions. */
export async function ensureSettings(database = db): Promise<AppSettings> {
  return database.transaction('rw', database.settings, async () => {
    const existing = await database.settings.get('app')
    const merged = { ...defaultSettings(), ...existing } as AppSettings
    if (!existing || Object.keys(merged).length !== Object.keys(existing).length) {
      await database.settings.put(merged)
    }
    return merged
  })
}

export async function updateSettings(patch: Partial<Omit<AppSettings, 'key'>>, database = db): Promise<void> {
  await database.transaction('rw', database.settings, async () => {
    const current = (await database.settings.get('app')) ?? defaultSettings()
    await database.settings.put({ ...current, ...patch, key: 'app' })
  })
}

export function emptyDaily(date: string): DailyLog {
  return {
    date,
    kanaSeconds: 0,
    kanaAttempts: 0,
    kanaCorrect: 0,
    reviews: 0,
    newCards: 0,
    newKanji: 0,
    grammarVideos: 0,
    immersionMinutes: 0,
  }
}

type NumericDailyField = Exclude<keyof DailyLog, 'date'>

/** Adds deltas to a day's log (values are clamped at 0). */
export async function addToDaily(
  delta: Partial<Record<NumericDailyField, number>>,
  date = dayKey(),
  database = db,
): Promise<void> {
  await database.transaction('rw', database.daily, async () => {
    const log = (await database.daily.get(date)) ?? emptyDaily(date)
    for (const [k, v] of Object.entries(delta) as [NumericDailyField, number][]) {
      log[k] = Math.max(0, (log[k] ?? 0) + v)
    }
    await database.daily.put(log)
  })
}

export async function saveKanaStat(stat: KanaStat, database = db): Promise<void> {
  await database.kanaStats.put(stat)
}

export async function loadKanaStats(database = db): Promise<Map<string, KanaStat>> {
  const all = await database.kanaStats.toArray()
  return new Map(all.map((s) => [s.id, s]))
}

export async function loadWordStats(database = db): Promise<Map<string, WordStat>> {
  const all = await database.wordStats.toArray()
  return new Map(all.map((s) => [s.id, s]))
}

export async function saveWordStat(stat: WordStat, database = db): Promise<void> {
  await database.wordStats.put(stat)
}
