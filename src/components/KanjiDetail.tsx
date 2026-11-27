import { toKatakana } from '../data/kana'
import { formatKun, type KanjiEntry } from '../data/kanji'
import { speak } from '../lib/tts'
import { Furigana } from './Furigana'

/** Meanings, readings and example words for a kanji. */
export function KanjiDetail({
  entry,
  inDeck,
  voiceURI,
  rate,
}: {
  entry: KanjiEntry
  /** Vocabulary ids ("word|reading") already in the deck, to mark familiar examples */
  inDeck?: Set<string>
  voiceURI?: string
  rate?: number
}) {
  return (
    <div className="space-y-3 text-left">
      <p className="text-xl font-medium">{entry.meanings.join(', ')}</p>
      <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {entry.on.length > 0 && (
          <>
            <span className="text-stone-500">On</span>
            <span className="font-jp">{entry.on.map(toKatakana).join('、')}</span>
          </>
        )}
        {entry.kun.length > 0 && (
          <>
            <span className="text-stone-500">Kun</span>
            <span className="font-jp">{entry.kun.map(formatKun).join('、')}</span>
          </>
        )}
        <span className="text-stone-500">Goresan</span>
        <span>
          {entry.strokes} · {entry.level}
        </span>
      </div>
      {entry.examples.length > 0 && (
        <div>
          <p className="mb-1 text-xs tracking-wide text-stone-500 uppercase">Contoh kata</p>
          <ul className="space-y-1">
            {entry.examples.map((ex) => (
              <li key={ex.word}>
                <button
                  type="button"
                  onClick={() => speak(ex.reading, { voiceURI, rate })}
                  className="flex w-full flex-wrap items-baseline gap-x-2 rounded-lg px-1 text-left hover:bg-stone-100 dark:hover:bg-stone-800"
                  title="Dengar"
                >
                  <span className="font-jp text-lg leading-[1.9]">
                    <Furigana surface={ex.word} reading={ex.reading} />
                  </span>
                  <span className="text-sm text-stone-600 dark:text-stone-300">{ex.meaning}</span>
                  {inDeck?.has(`${ex.word}|${ex.reading}`) && <span className="text-xs text-emerald-600">✓ di deck</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
