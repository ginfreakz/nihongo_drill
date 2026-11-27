import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db, type AppSettings, type DailyLog, type KanaStat, type Song, type SrsCard, type VocabItem } from './db/schema'
import { emptyDaily } from './db/repo'
import { dayKey } from './lib/day'

export function useSettings(): AppSettings | undefined {
  return useLiveQuery(() => db.settings.get('app'), [])
}

/** Current study-day key; re-evaluated every minute so the app rolls over at 04:00. */
export function useToday(): string {
  const [today, setToday] = useState(() => dayKey())
  useEffect(() => {
    const id = window.setInterval(() => setToday(dayKey()), 60_000)
    const onVisible = () => document.visibilityState === 'visible' && setToday(dayKey())
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return today
}

export function useDaily(date: string): DailyLog {
  const log = useLiveQuery(() => db.daily.get(date), [date])
  return log ?? emptyDaily(date)
}

export function useAllDaily(): Map<string, DailyLog> | undefined {
  return useLiveQuery(async () => {
    const all = await db.daily.toArray()
    return new Map(all.map((l) => [l.date, l]))
  }, [])
}

export function useKanaStats(): Map<string, KanaStat> | undefined {
  return useLiveQuery(async () => {
    const all = await db.kanaStats.toArray()
    return new Map(all.map((s) => [s.id, s]))
  }, [])
}

/** All SRS cards grouped by item id (live). */
export function useCardsByItem(): Map<string, SrsCard[]> | undefined {
  return useLiveQuery(async () => {
    const map = new Map<string, SrsCard[]>()
    for (const c of await db.cards.toArray()) {
      const list = map.get(c.itemId)
      if (list) list.push(c)
      else map.set(c.itemId, [c])
    }
    return map
  }, [])
}

export function useSongs(): Song[] | undefined {
  return useLiveQuery(() => db.songs.orderBy('updatedAt').reverse().toArray(), [])
}

export function useSong(id: string | undefined): Song | null | undefined {
  return useLiveQuery(async () => (id ? ((await db.songs.get(id)) ?? null) : null), [id])
}

export function useVocabMap(): Map<string, VocabItem> | undefined {
  return useLiveQuery(async () => new Map((await db.vocab.toArray()).map((v) => [v.id, v])), [])
}

/** Due + new counts for today across the vocabulary and kanji decks (live). */
export function useReviewCounts(
  newVocabRemaining: number,
  newKanjiRemaining = 0,
): { due: number; fresh: number; freshKanji: number; total: number } | undefined {
  return useLiveQuery(async () => {
    const now = Date.now()
    const cards = await db.cards.toArray()
    const active = cards.filter((c) => !c.suspended)
    const due = active.filter((c) => c.state !== 0 && c.due <= now).length
    const newOf = (deck: string) => new Set(active.filter((c) => c.state === 0 && c.deck === deck).map((c) => c.itemId)).size
    return {
      due,
      fresh: Math.min(newVocabRemaining, newOf('vocab')),
      freshKanji: Math.min(newKanjiRemaining, newOf('kanji')),
      total: cards.length,
    }
  }, [newVocabRemaining, newKanjiRemaining])
}
