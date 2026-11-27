import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card, type Grade } from 'ts-fsrs'
import type { Pace, SrsCard } from '../db/schema'

export { Rating, State }
export type { Grade }

/**
 * FSRS settings from the routine: 90% desired retention, 10-minute (re)learning step.
 * Fuzz spreads reviews out so cards added together don't all come due on the same day.
 */
const scheduler = fsrs(
  generatorParameters({
    request_retention: 0.9,
    enable_fuzz: true,
    enable_short_term: true,
    learning_steps: ['10m'],
    relearning_steps: ['10m'],
  }),
)

export const GRADES: Grade[] = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]

/** Cards in learning that come due within this window are shown early instead of making you wait. */
export const LEARN_AHEAD_MS = 20 * 60_000

export function cardId(deck: string, cardType: string, itemId: string): string {
  return `${deck}:${cardType}:${itemId}`
}

function toFsrs(c: SrsCard): Card {
  return {
    due: new Date(c.due),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsed_days,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state as State,
    last_review: c.last_review ? new Date(c.last_review) : undefined,
  }
}

function fromFsrs(base: SrsCard, card: Card): SrsCard {
  return {
    ...base,
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review?.getTime(),
  }
}

export function createCard(deck: string, cardType: string, itemId: string, now = Date.now()): SrsCard {
  const empty = createEmptyCard(new Date(now))
  return fromFsrs({ id: cardId(deck, cardType, itemId), deck, cardType, itemId } as SrsCard, empty)
}

export function gradeCard(card: SrsCard, grade: Grade, now = Date.now()): SrsCard {
  const { card: next } = scheduler.next(toFsrs(card), new Date(now), grade)
  return fromFsrs(card, next)
}

/** Milliseconds until the card would be due again for each grade (for the button labels). */
export function previewIntervals(card: SrsCard, now = Date.now()): Record<Grade, number> {
  const preview = scheduler.repeat(toFsrs(card), new Date(now))
  const out = {} as Record<Grade, number>
  for (const g of GRADES) out[g] = preview[g].card.due.getTime() - now
  return out
}

export function formatInterval(ms: number): string {
  const min = ms / 60_000
  if (min < 60) return `${Math.max(1, Math.round(min))} mnt`
  const hours = min / 60
  if (hours < 24) return `${Math.round(hours)} jam`
  const days = hours / 24
  if (days < 30) return `${Math.round(days)} hr`
  if (days < 365) return `${(days / 30).toFixed(days < 60 ? 1 : 0).replace('.', ',')} bln`
  return `${(days / 365).toFixed(1).replace('.', ',')} thn`
}

/** New vocabulary cards per day for each pace preset (N3 in roughly 12 / 9 / 6 months). */
export const NEW_PER_DAY: Record<Pace, number> = { santai: 10, normal: 14, ngebut: 20 }

/**
 * Today's queue: due reviews first (oldest first), then new cards up to the daily limit.
 * Only one new card per item is introduced at a time, so the reading and meaning cards
 * of the same word don't show up back to back.
 */
export function buildQueue(cards: SrsCard[], now: number, newRemaining: number): SrsCard[] {
  const active = cards.filter((c) => !c.suspended)
  const due = active.filter((c) => c.state !== State.New && c.due <= now).sort((a, b) => a.due - b.due)
  const busyItems = new Set(due.map((c) => c.itemId))
  const news: SrsCard[] = []
  const newCards = active.filter((c) => c.state === State.New).sort((a, b) => a.due - b.due || a.id.localeCompare(b.id))
  for (const c of newCards) {
    if (news.length >= newRemaining) break
    if (busyItems.has(c.itemId)) continue
    busyItems.add(c.itemId)
    news.push(c)
  }
  return [...due, ...news]
}

/** Picks the next card to show from a session queue, allowing learning cards slightly early. */
export function nextInSession(queue: SrsCard[], now: number): SrsCard | undefined {
  const ready = queue.filter((c) => c.due <= now || c.state === State.New)
  if (ready.length) {
    // Due reviews/learning before new cards, keeping the queue order otherwise.
    return ready.find((c) => c.state !== State.New) ?? ready[0]
  }
  const soon = queue.filter((c) => c.due - now <= LEARN_AHEAD_MS).sort((a, b) => a.due - b.due)
  return soon[0]
}

export type MemoryStatus = 'new' | 'learning' | 'known' | 'mature'

/** How well an item (e.g. a word with a reading + meaning card) is known, from its cards. */
export function memoryStatus(cards: SrsCard[] | undefined): MemoryStatus {
  if (!cards?.length) return 'new'
  if (cards.some((c) => c.state !== State.Review)) return 'learning'
  return cards.every((c) => c.scheduled_days >= 21) ? 'mature' : 'known'
}
