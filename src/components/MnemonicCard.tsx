import { getMnemonic } from '../data/mnemonics'
import { KANA_BY_ID } from '../data/kana'
import { displayRomaji, WORD_BY_KANA } from '../lib/wordMatch'
import { speak } from '../lib/tts'
import { cx } from './ui'

/** Visual memory hook for a kana: emoji + shape story + a familiar example word. */
export function MnemonicCard({
  kana,
  voiceURI,
  rate,
  className,
  showKana = false,
}: {
  kana: string
  voiceURI?: string
  rate?: number
  className?: string
  showKana?: boolean
}) {
  const m = getMnemonic(kana)
  if (!m) return null
  const word = m.word ? WORD_BY_KANA.get(m.word) : undefined
  const romaji = KANA_BY_ID.get(kana)?.romaji[0]

  return (
    <div
      className={cx(
        'flex gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-left dark:border-amber-900/60 dark:bg-amber-950/30',
        className,
      )}
    >
      <div className="flex shrink-0 flex-col items-center">
        <span className="text-4xl leading-none" aria-hidden>
          {m.emoji}
        </span>
        {showKana && (
          <span className="font-jp mt-1 text-2xl">
            {kana} <span className="text-sm text-stone-500">{romaji}</span>
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug text-stone-700 dark:text-stone-200">{m.hint}</p>
        {word && (
          <button
            type="button"
            onClick={() => speak(word.kana, { voiceURI, rate })}
            className="mt-1.5 inline-flex flex-wrap items-baseline gap-x-1.5 rounded-lg text-left text-sm hover:underline"
            title="Dengar"
          >
            <span className="font-jp text-base font-semibold text-shu-700 dark:text-shu-100">{word.kana}</span>
            <span className="text-stone-500">{displayRomaji(word.kana)}</span>
            <span className="text-stone-600 dark:text-stone-300">= {word.meaning}</span>
            <span aria-hidden className="text-xs">
              🔊
            </span>
          </button>
        )}
      </div>
    </div>
  )
}
