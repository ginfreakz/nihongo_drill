import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { GRAMMAR, grammarLinks, type GrammarPoint } from '../../data/grammar'
import type { JlptLevel } from '../../data/jlpt'
import { addToDaily } from '../../db/repo'
import { db, type GrammarProgress } from '../../db/schema'
import { useToday } from '../../hooks'
import { dayKey } from '../../lib/day'
import { Card, ProgressBar, Segmented, cx } from '../../components/ui'

const CURE_DOLLY = 'https://www.youtube.com/results?search_query=cure+dolly+organic+japanese'

export function useGrammarProgress(): Map<string, GrammarProgress> | undefined {
  return useLiveQuery(async () => new Map((await db.grammar.toArray()).map((g) => [g.id, g])), [])
}

/** First grammar point not yet learned, in learning order (N5 → N3). */
export function nextGrammarPoint(progress: Map<string, GrammarProgress>): GrammarPoint | undefined {
  return GRAMMAR.find((g) => !progress.get(g.id)?.learnedAt)
}

export function GrammarPage() {
  const progress = useGrammarProgress()
  const today = useToday()
  const [level, setLevel] = useState<JlptLevel>('N5')
  const [openNote, setOpenNote] = useState<string | null>(null)

  if (!progress) return null

  const toggle = async (p: GrammarPoint) => {
    const current = progress.get(p.id)
    if (current?.learnedAt) {
      await db.grammar.put({ ...current, learnedAt: undefined })
      // Only take it off today's count if it was marked today.
      if (dayKey(current.learnedAt) === today) await addToDaily({ grammarVideos: -1 }, today)
    } else {
      await db.grammar.put({ id: p.id, note: current?.note, learnedAt: Date.now() })
      await addToDaily({ grammarVideos: 1 }, today)
    }
  }

  const saveNote = async (p: GrammarPoint, note: string) => {
    const current = progress.get(p.id)
    await db.grammar.put({ id: p.id, learnedAt: current?.learnedAt, note: note.trim() || undefined })
  }

  const list = GRAMMAR.filter((g) => g.level === level)
  const learned = (lvl: JlptLevel) => GRAMMAR.filter((g) => g.level === lvl && progress.get(g.id)?.learnedAt).length
  const total = (lvl: JlptLevel) => GRAMMAR.filter((g) => g.level === lvl).length
  const next = nextGrammarPoint(progress)

  return (
    <div className="space-y-4 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Grammar</h1>
        <Segmented<JlptLevel>
          value={level}
          onChange={setLevel}
          options={(['N5', 'N4', 'N3'] as JlptLevel[]).map((l) => ({ value: l, label: `${l} (${learned(l)}/${total(l)})` }))}
        />
      </div>

      <Card className="space-y-2 text-sm text-stone-600 dark:text-stone-300">
        <p>
          Cara pakai: tonton penjelasannya (routine menyarankan seri{' '}
          <a href={CURE_DOLLY} target="_blank" rel="noreferrer" className="text-shu-600 hover:underline">
            Cure Dolly
          </a>
          , 3 video per hari), tulis catatan singkat, lalu centang poinnya. Setiap poin yang dicentang dihitung ke target grammar harian.
        </p>
        {next && (
          <p>
            Poin berikutnya: <b className="font-jp">{next.pattern}</b> ({next.level}) = {next.meaning}
          </p>
        )}
        <ProgressBar value={learned(level)} max={total(level)} />
      </Card>

      <Card className="p-0">
        <ul className="divide-y divide-stone-200 dark:divide-stone-800">
          {list.map((p, i) => {
            const st = progress.get(p.id)
            const done = !!st?.learnedAt
            const links = grammarLinks(p)
            return (
              <li key={p.id} id={p.id} className={cx('px-4 py-3', next?.id === p.id && 'bg-shu-50/60 dark:bg-shu-700/10')}>
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => void toggle(p)}
                    aria-label={done ? 'Tandai belum paham' : 'Tandai sudah paham'}
                    className={cx(
                      'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border-2 text-xs font-bold',
                      done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-stone-300 text-transparent hover:border-stone-500 dark:border-stone-600',
                    )}
                  >
                    ✓
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-3">
                      <span className="text-xs text-stone-400 tabular-nums">{i + 1}</span>
                      <span className={cx('font-jp text-lg', done && 'text-stone-500')}>{p.pattern}</span>
                      <span className="text-sm text-stone-600 dark:text-stone-300">{p.meaning}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-3 text-xs">
                      <a href={links.video} target="_blank" rel="noreferrer" className="text-shu-600 hover:underline">
                        🎬 Video
                      </a>
                      <a href={links.article} target="_blank" rel="noreferrer" className="text-shu-600 hover:underline">
                        🔎 Penjelasan & contoh
                      </a>
                      <button type="button" onClick={() => setOpenNote(openNote === p.id ? null : p.id)} className="text-stone-500 hover:underline">
                        📝 {st?.note ? 'Catatan' : 'Tambah catatan'}
                      </button>
                    </div>
                    {st?.note && openNote !== p.id && <p className="mt-1 text-sm whitespace-pre-line text-stone-600 dark:text-stone-300">{st.note}</p>}
                    {openNote === p.id && (
                      <textarea
                        autoFocus
                        defaultValue={st?.note ?? ''}
                        onBlur={(e) => {
                          void saveNote(p, e.target.value)
                          setOpenNote(null)
                        }}
                        rows={3}
                        placeholder="Contoh kalimat atau catatanmu sendiri…"
                        className="font-jp mt-2 w-full rounded-lg border border-stone-300 bg-white p-2 text-sm dark:border-stone-700 dark:bg-stone-900"
                      />
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}
