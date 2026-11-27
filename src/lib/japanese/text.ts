/** Katakana → hiragana (ー and other characters are kept). */
export function toHiragana(s: string): string {
  return Array.from(s)
    .map((ch) => {
      const c = ch.codePointAt(0)!
      return c >= 0x30a1 && c <= 0x30f6 ? String.fromCodePoint(c - 0x60) : ch
    })
    .join('')
}

export const isKanaChar = (ch: string) => /^[ぁ-ゖゝゞァ-ヺーヽヾ]$/.test(ch)
export const isKanjiChar = (ch: string) => /^[一-鿿㐀-䶿々〆ヶ豈-﫿]$/.test(ch)
export const hasKanji = (s: string) => Array.from(s).some(isKanjiChar)
export const isJapanese = (s: string) => Array.from(s).some((ch) => isKanaChar(ch) || isKanjiChar(ch))

export interface FuriganaPart {
  text: string
  /** Reading shown above the text (only for kanji runs) */
  ruby?: string
}

/**
 * Splits a word into parts so furigana sits only above kanji:
 * ("走っ", "はしっ") → [{text:"走", ruby:"はし"}, {text:"っ"}].
 * Falls back to one ruby over the whole word if the reading can't be aligned.
 */
export function furiganaParts(surface: string, reading: string): FuriganaPart[] {
  if (!hasKanji(surface)) return [{ text: surface }]
  const hira = toHiragana(reading)
  // Split surface into runs of kanji vs non-kanji.
  const runs: { text: string; kanji: boolean }[] = []
  for (const ch of Array.from(surface)) {
    const k = isKanjiChar(ch)
    const last = runs[runs.length - 1]
    if (last && last.kanji === k) last.text += ch
    else runs.push({ text: ch, kanji: k })
  }
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = runs.map((r) => (r.kanji ? '(.+?)' : `(${escape(toHiragana(r.text))})`)).join('')
  const m = new RegExp(`^${pattern}$`).exec(hira)
  if (!m) return [{ text: surface, ruby: hira }]
  return runs.map((r, i) => (r.kanji ? { text: r.text, ruby: m[i + 1] } : { text: r.text }))
}
