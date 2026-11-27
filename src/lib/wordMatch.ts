import { KANA_BY_ID } from '../data/kana'
import { WORDS, type Word } from '../data/words'
import type { MatchResult } from './kanaMatch'

export interface Token {
  kana: string
  /** Accepted romaji for this token (first = canonical) */
  options: string[]
  /** Kana item ids that must be unlocked to read this token */
  requires: string[]
}

const SOKUON = new Set(['っ', 'ッ'])
const CHOON = 'ー'
const VOWELS = new Set(['a', 'i', 'u', 'e', 'o'])

const cache = new Map<string, Token[]>()

/**
 * Splits a kana word into tokens that reuse the kana drill's accepted romaji,
 * so anything accepted in the kana drill is also accepted when reading words.
 */
export function tokenize(word: string): Token[] {
  const cached = cache.get(word)
  if (cached) return cached

  type Raw = { kind: 'item'; kana: string } | { kind: 'sokuon'; kana: string } | { kind: 'choon' }
  const chars = Array.from(word)
  const raws: Raw[] = []
  for (let i = 0; i < chars.length; i++) {
    const pair = chars[i] + (chars[i + 1] ?? '')
    if (chars[i + 1] && KANA_BY_ID.has(pair)) {
      raws.push({ kind: 'item', kana: pair })
      i++
    } else if (KANA_BY_ID.has(chars[i])) raws.push({ kind: 'item', kana: chars[i] })
    else if (SOKUON.has(chars[i])) raws.push({ kind: 'sokuon', kana: chars[i] })
    else if (chars[i] === CHOON) raws.push({ kind: 'choon' })
    else throw new Error(`Unsupported character "${chars[i]}" in "${word}"`)
  }

  const itemToken = (kana: string, next?: Raw): Token => {
    const item = KANA_BY_ID.get(kana)!
    let options = item.romaji
    if (kana === 'ん' || kana === 'ン') {
      const nextRomaji = next?.kind === 'item' ? KANA_BY_ID.get(next.kana)!.romaji[0] : ''
      // Before a vowel or "y", a single "n" would merge into the next syllable (ほにゃ instead of ほんや).
      options = nextRomaji && (VOWELS.has(nextRomaji[0]) || nextRomaji[0] === 'y') ? ['nn', "n'"] : ['n', 'nn']
    }
    return { kana, options, requires: [item.id] }
  }

  const tokens: Token[] = []
  for (let i = 0; i < raws.length; i++) {
    const raw = raws[i]
    if (raw.kind === 'item') {
      tokens.push(itemToken(raw.kana, raws[i + 1]))
    } else if (raw.kind === 'sokuon') {
      const next = raws[i + 1]
      if (next?.kind !== 'item') throw new Error(`Small tsu must precede a kana in "${word}"`)
      const nextToken = itemToken(next.kana, raws[i + 2])
      const doubled = nextToken.options.flatMap((o) => [o[0] + o, ...(o.startsWith('ch') ? ['t' + o] : [])])
      const tsu = raw.kana === 'っ' ? 'つ' : 'ツ'
      tokens.push({ kana: raw.kana + nextToken.kana, options: [...new Set(doubled)], requires: [tsu, ...nextToken.requires] })
      i++
    } else {
      const prev = tokens[tokens.length - 1]
      if (!prev) throw new Error(`Long vowel mark at start of "${word}"`)
      const vowel = prev.options[0].slice(-1)
      tokens.push({ kana: CHOON, options: [vowel, '-'], requires: [] })
    }
  }
  cache.set(word, tokens)
  return tokens
}

export function displayRomaji(word: string): string {
  return tokensRomaji(tokenize(word))
}

export function tokensRomaji(tokens: Token[]): string {
  return tokens.map((t) => t.options[0]).join('')
}

export function normalizeWordInput(input: string): string {
  return input.toLowerCase().replace(/[^a-z'-]/g, '')
}

export interface WordMatch {
  result: MatchResult
  /** Input rendered IME-style: matched tokens as kana followed by the pending romaji */
  preview: string
}

export function matchWord(input: string, word: string): WordMatch {
  return matchTokens(input, tokenize(word))
}

/** Matches romaji input against a token sequence (a word, or a whole lyric line). */
export function matchTokens(input: string, tokens: Token[]): WordMatch {
  const s = normalizeWordInput(input)
  if (!s) return { result: 'empty', preview: '' }
  let exact = false
  let partial = false
  let bestTokens = 0
  let bestPos = 0

  const visit = (i: number, pos: number) => {
    if (i > bestTokens || (i === bestTokens && pos > bestPos)) {
      bestTokens = i
      bestPos = pos
    }
    if (pos === s.length) {
      if (i === tokens.length) exact = true
      else partial = true
      return
    }
    if (i === tokens.length) return
    const rest = s.slice(pos)
    for (const o of tokens[i].options) {
      if (rest.startsWith(o)) visit(i + 1, pos + o.length)
      else if (o.startsWith(rest)) partial = true
    }
  }
  visit(0, 0)

  const result: MatchResult = exact ? (partial ? 'exact-ambiguous' : 'exact') : partial ? 'partial' : 'wrong'
  const preview =
    tokens
      .slice(0, bestTokens)
      .map((t) => t.kana)
      .join('') + s.slice(bestPos)
  return { result, preview }
}

export function requiredKana(word: string): Set<string> {
  return new Set(tokenize(word).flatMap((t) => t.requires))
}

/** Words whose kana are all unlocked. */
export function readableWords(unlockedKana: Set<string>, words: Word[] = WORDS): Word[] {
  return words.filter((w) => [...requiredKana(w.kana)].every((k) => unlockedKana.has(k)))
}

export const WORD_BY_KANA: Map<string, Word> = new Map(WORDS.map((w) => [w.kana, w]))
