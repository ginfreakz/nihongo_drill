/** Compact JMdict entry: [kanji forms, kana forms, English gloss, common flag] (see scripts/prepare-assets.mjs). */
export type DictEntry = [string[], string[], string, number]

export interface DictData {
  version: string
  dictDate?: string
  source?: string
  entries: DictEntry[]
}

export interface DictResult {
  word: string
  reading: string
  gloss: string
  common: boolean
}

export class Dictionary {
  readonly entries: DictEntry[]
  private index = new Map<string, number[]>()

  constructor(data: DictData) {
    this.entries = data.entries
    this.entries.forEach((e, i) => {
      for (const form of [...e[0], ...e[1]]) {
        const list = this.index.get(form)
        if (list) list.push(i)
        else this.index.set(form, [i])
      }
    })
  }

  /** Best entry for a word, preferring entries with the given reading and common words. */
  lookup(word: string, reading?: string): DictResult | undefined {
    const ids = this.index.get(word)
    if (!ids?.length) return undefined
    const score = (e: DictEntry) =>
      (reading && e[1].includes(reading) ? 4 : 0) + (e[0].includes(word) || (!e[0].length && e[1].includes(word)) ? 2 : 0) + (e[3] ? 1 : 0)
    const best = ids.map((i) => this.entries[i]).reduce((a, b) => (score(b) > score(a) ? b : a))
    return {
      word: best[0].includes(word) ? word : (best[0][0] ?? best[1][0]),
      reading: reading && best[1].includes(reading) ? reading : best[1][0],
      gloss: best[2],
      common: best[3] === 1,
    }
  }
}

let dictPromise: Promise<Dictionary> | null = null

/** Lazily loads the dictionary (≈19 MB JSON, cached by the service worker after the first load). */
export function getDictionary(): Promise<Dictionary> {
  dictPromise ??= fetch(`${import.meta.env.BASE_URL}dict/jmdict.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`Gagal memuat kamus: ${r.status}`)
      return r.json() as Promise<DictData>
    })
    .then((d) => new Dictionary(d))
    .catch((e) => {
      dictPromise = null
      throw e
    })
  return dictPromise
}
