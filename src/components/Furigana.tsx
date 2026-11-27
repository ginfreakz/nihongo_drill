import { furiganaParts } from '../lib/japanese/text'

/** Renders a word with furigana above its kanji (ruby). */
export function Furigana({ surface, reading, show = true }: { surface: string; reading: string; show?: boolean }) {
  if (!show || !reading) return <>{surface}</>
  return (
    <>
      {furiganaParts(surface, reading).map((p, i) =>
        p.ruby ? (
          <ruby key={i}>
            {p.text}
            <rt className="text-[0.55em] font-normal text-stone-500">{p.ruby}</rt>
          </ruby>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  )
}
