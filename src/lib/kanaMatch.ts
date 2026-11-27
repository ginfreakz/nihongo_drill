/** How long an answer like "n" waits for a possible second "n" before being accepted. */
export const AMBIGUOUS_WAIT_MS = 350

export type MatchResult =
  /** Fully matches an accepted answer and cannot be extended into another one */
  | 'exact'
  /** Matches an accepted answer but is also the start of a longer accepted answer (e.g. "n" vs "nn") */
  | 'exact-ambiguous'
  /** Could still become a correct answer */
  | 'partial'
  /** Can no longer become a correct answer */
  | 'wrong'
  | 'empty'

export function normalizeRomaji(input: string): string {
  return input.trim().toLowerCase().replace(/[^a-z]/g, '')
}

export function matchRomaji(input: string, accepted: string[]): MatchResult {
  const s = normalizeRomaji(input)
  if (!s) return 'empty'
  const isExact = accepted.includes(s)
  const isPrefixOfLonger = accepted.some((a) => a.length > s.length && a.startsWith(s))
  if (isExact) return isPrefixOfLonger ? 'exact-ambiguous' : 'exact'
  if (isPrefixOfLonger) return 'partial'
  return 'wrong'
}
