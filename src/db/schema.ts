import Dexie, { type EntityTable } from 'dexie'

export interface Attempt {
  ok: boolean
  /** Response time in ms (time until the correct answer was completed, or until the mistake) */
  ms: number
  /** Timestamp */
  t: number
}

/** Rolling statistics per kana character. */
export interface KanaStat {
  id: string // kana item id
  /** Most recent typing attempts (newest last), capped at RECENT_LIMIT */
  typing: Attempt[]
  listen: Attempt[]
  typingTotal: number
  typingCorrect: number
  listenTotal: number
  listenCorrect: number
  lastSeen: number
}

/** A song added by the user. Lyrics are pasted by the user and stay on this device. */
export interface Song {
  id: string
  title: string
  artist: string
  url?: string
  lyrics: string
  /** Corrected readings per surface form (songs often use special readings) */
  overrides: Record<string, string>
  listens: number
  createdAt: number
  updatedAt: number
}

/** A vocabulary item in the SRS (from songs now, JLPT lists later). */
export interface VocabItem {
  /** "word|reading" */
  id: string
  word: string
  reading: string
  meaning: string
  /** Where it came from, e.g. "song:<id>" */
  sources: string[]
  /** Example line (e.g. the lyric line it was found in) */
  context?: string
  contextSource?: string
  /** JLPT level if the word is in a JLPT list ("N5", "N4", "N3") */
  level?: string
  /** Extra info, e.g. alternative spellings or the grammar pattern */
  note?: string
  createdAt: number
}

/** A grammar point marked as learned on the Grammar page. */
export interface GrammarProgress {
  id: string
  learnedAt?: number
  note?: string
}

/** Rolling statistics per word in the word-reading drill. */
export interface WordStat {
  id: string // word kana
  recent: Attempt[]
  total: number
  correct: number
  lastSeen: number
}

export type DrillModeKey = 'typing' | 'listen' | 'words' | 'lyrics' | 'vocabListen'

export type KanaMinutesSetting = 'auto' | number
export type Pace = 'santai' | 'normal' | 'ngebut'

export interface AppSettings {
  key: 'app'
  /** Study-day key of the first day the app was used */
  startDate: string
  /** Number of kana groups (in KANA_GROUPS order) that are unlocked */
  kanaUnlocked: number
  kanaMinutes: KanaMinutesSetting
  grammarGoal: number
  immersionGoal: number
  pace: Pace
  ttsVoiceURI?: string
  ttsRate: number
  /** Play audio automatically (off = quiet mode, e.g. at the office) */
  autoSpeak: boolean
  /** JLPT levels whose word lists were added to the deck */
  jlptStarted: string[]
  /** Study day each vocabulary level was added (kanji for a level start 4 days later, like the routine) */
  jlptStartedAt: Record<string, string>
  /** JLPT levels whose kanji were added to the kanji deck */
  kanjiStarted: string[]
  /** Personal best: correct answers per minute, per drill mode (sessions ≥ 1 minute) */
  records: Partial<Record<DrillModeKey, number>>
  lastBackupAt?: number
}

/** Per study-day activity log. */
export interface DailyLog {
  date: string // day key
  kanaSeconds: number
  kanaAttempts: number
  kanaCorrect: number
  reviews: number
  newCards: number
  /** New kanji introduced (counted separately from vocabulary) */
  newKanji: number
  grammarVideos: number
  immersionMinutes: number
}

/** SRS card (used from the vocabulary milestone onward). Dates are stored as epoch ms to stay JSON friendly. */
export interface SrsCard {
  id: string
  deck: string
  itemId: string
  cardType: string
  due: number
  state: number
  stability: number
  difficulty: number
  elapsed_days: number
  scheduled_days: number
  learning_steps: number
  reps: number
  lapses: number
  last_review?: number
  suspended?: boolean
  /** New-card lane: 0 = words you added yourself (songs), 1 = JLPT list. New cards alternate between lanes. */
  priority?: number
}

export interface ReviewLog {
  id?: number
  cardId: string
  ts: number
  rating: number
  ms: number
}

export class NihongoDB extends Dexie {
  declare settings: EntityTable<AppSettings, 'key'>
  declare kanaStats: EntityTable<KanaStat, 'id'>
  declare daily: EntityTable<DailyLog, 'date'>
  declare cards: EntityTable<SrsCard, 'id'>
  declare reviewLogs: EntityTable<ReviewLog, 'id'>
  declare wordStats: EntityTable<WordStat, 'id'>
  declare songs: EntityTable<Song, 'id'>
  declare vocab: EntityTable<VocabItem, 'id'>
  declare grammar: EntityTable<GrammarProgress, 'id'>

  constructor(name = 'nihongo-drill') {
    super(name)
    this.version(1).stores({
      settings: 'key',
      kanaStats: 'id',
      daily: 'date',
      cards: 'id, deck, due, state',
      reviewLogs: '++id, cardId, ts',
    })
    this.version(2).stores({
      wordStats: 'id',
    })
    this.version(3).stores({
      cards: 'id, deck, due, state, itemId',
      songs: 'id, updatedAt',
      vocab: 'id, createdAt',
    })
    this.version(4).stores({
      grammar: 'id',
    })
  }
}

export const db = new NihongoDB()

export const ALL_TABLES = ['settings', 'kanaStats', 'daily', 'cards', 'reviewLogs', 'wordStats', 'songs', 'vocab', 'grammar'] as const
export type TableName = (typeof ALL_TABLES)[number]
