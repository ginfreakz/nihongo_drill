export type Script = 'hiragana' | 'katakana'

export interface KanaItem {
  /** Unique id = the kana itself (hiragana and katakana never collide) */
  id: string
  kana: string
  /** Accepted romaji answers. The first one is the canonical answer shown to the user. */
  romaji: string[]
  script: Script
  groupId: string
}

export interface KanaGroup {
  id: string
  script: Script
  /** Short label, e.g. "か行" */
  label: string
  /** Rows used for chart display; each row is a list of item ids (null = empty cell) */
  rows: (string | null)[][]
  items: KanaItem[]
  /** Target average response time (ms) to count as mastered */
  targetMs: number
}

// Raw hiragana definitions: [kana, ...accepted romaji]. null = empty cell in the chart.
type Cell = [string, ...string[]] | null
interface RawGroup {
  key: string
  label: string
  rows: Cell[][]
  multi?: boolean // two-character kana (yōon / extended) get a more lenient speed target
}

const HIRAGANA_GROUPS: RawGroup[] = [
  { key: 'a', label: 'あ行', rows: [[['あ', 'a'], ['い', 'i'], ['う', 'u'], ['え', 'e'], ['お', 'o']]] },
  { key: 'ka', label: 'か行', rows: [[['か', 'ka'], ['き', 'ki'], ['く', 'ku'], ['け', 'ke'], ['こ', 'ko']]] },
  { key: 'sa', label: 'さ行', rows: [[['さ', 'sa'], ['し', 'shi', 'si'], ['す', 'su'], ['せ', 'se'], ['そ', 'so']]] },
  { key: 'ta', label: 'た行', rows: [[['た', 'ta'], ['ち', 'chi', 'ti'], ['つ', 'tsu', 'tu'], ['て', 'te'], ['と', 'to']]] },
  { key: 'na', label: 'な行', rows: [[['な', 'na'], ['に', 'ni'], ['ぬ', 'nu'], ['ね', 'ne'], ['の', 'no']]] },
  { key: 'ha', label: 'は行', rows: [[['は', 'ha'], ['ひ', 'hi'], ['ふ', 'fu', 'hu'], ['へ', 'he'], ['ほ', 'ho']]] },
  { key: 'ma', label: 'ま行', rows: [[['ま', 'ma'], ['み', 'mi'], ['む', 'mu'], ['め', 'me'], ['も', 'mo']]] },
  { key: 'ya', label: 'や行', rows: [[['や', 'ya'], null, ['ゆ', 'yu'], null, ['よ', 'yo']]] },
  { key: 'ra', label: 'ら行', rows: [[['ら', 'ra'], ['り', 'ri'], ['る', 'ru'], ['れ', 're'], ['ろ', 'ro']]] },
  { key: 'wa', label: 'わ・を・ん', rows: [[['わ', 'wa'], null, null, null, ['を', 'wo', 'o']], [['ん', 'n', 'nn'], null, null, null, null]] },
  {
    key: 'gaza',
    label: 'が行・ざ行',
    rows: [
      [['が', 'ga'], ['ぎ', 'gi'], ['ぐ', 'gu'], ['げ', 'ge'], ['ご', 'go']],
      [['ざ', 'za'], ['じ', 'ji', 'zi'], ['ず', 'zu'], ['ぜ', 'ze'], ['ぞ', 'zo']],
    ],
  },
  {
    key: 'dabapa',
    label: 'だ行・ば行・ぱ行',
    rows: [
      [['だ', 'da'], ['ぢ', 'ji', 'di'], ['づ', 'zu', 'du'], ['で', 'de'], ['ど', 'do']],
      [['ば', 'ba'], ['び', 'bi'], ['ぶ', 'bu'], ['べ', 'be'], ['ぼ', 'bo']],
      [['ぱ', 'pa'], ['ぴ', 'pi'], ['ぷ', 'pu'], ['ぺ', 'pe'], ['ぽ', 'po']],
    ],
  },
  {
    key: 'yoon1',
    label: 'きゃ・しゃ・ちゃ・にゃ',
    multi: true,
    rows: [
      [['きゃ', 'kya'], ['きゅ', 'kyu'], ['きょ', 'kyo']],
      [['しゃ', 'sha', 'sya'], ['しゅ', 'shu', 'syu'], ['しょ', 'sho', 'syo']],
      [['ちゃ', 'cha', 'tya', 'cya'], ['ちゅ', 'chu', 'tyu', 'cyu'], ['ちょ', 'cho', 'tyo', 'cyo']],
      [['にゃ', 'nya'], ['にゅ', 'nyu'], ['にょ', 'nyo']],
    ],
  },
  {
    key: 'yoon2',
    label: 'ひゃ・みゃ・りゃ',
    multi: true,
    rows: [
      [['ひゃ', 'hya'], ['ひゅ', 'hyu'], ['ひょ', 'hyo']],
      [['みゃ', 'mya'], ['みゅ', 'myu'], ['みょ', 'myo']],
      [['りゃ', 'rya'], ['りゅ', 'ryu'], ['りょ', 'ryo']],
    ],
  },
  {
    key: 'yoon3',
    label: 'ぎゃ・じゃ・びゃ・ぴゃ',
    multi: true,
    rows: [
      [['ぎゃ', 'gya'], ['ぎゅ', 'gyu'], ['ぎょ', 'gyo']],
      [['じゃ', 'ja', 'jya', 'zya'], ['じゅ', 'ju', 'jyu', 'zyu'], ['じょ', 'jo', 'jyo', 'zyo']],
      [['びゃ', 'bya'], ['びゅ', 'byu'], ['びょ', 'byo']],
      [['ぴゃ', 'pya'], ['ぴゅ', 'pyu'], ['ぴょ', 'pyo']],
    ],
  },
]

/** Extra katakana combinations used for loanwords (katakana only). */
const KATAKANA_EXTENDED: RawGroup = {
  key: 'ext',
  label: 'ファ・ティ・ヴ (serapan)',
  multi: true,
  rows: [
    [['ファ', 'fa'], ['フィ', 'fi'], ['フェ', 'fe'], ['フォ', 'fo']],
    [['ティ', 'ti', 'thi'], ['ディ', 'di', 'dhi'], ['トゥ', 'tu', 'twu'], ['ドゥ', 'du', 'dwu']],
    [['ウィ', 'wi'], ['ウェ', 'we'], ['ウォ', 'wo'], ['ヴ', 'vu']],
    [['シェ', 'she', 'sye'], ['ジェ', 'je', 'zye'], ['チェ', 'che', 'tye']],
  ],
}

/** Convert hiragana characters to katakana (code point offset 0x60). */
export function toKatakana(s: string): string {
  return Array.from(s)
    .map((ch) => {
      const c = ch.codePointAt(0)!
      return c >= 0x3041 && c <= 0x3096 ? String.fromCodePoint(c + 0x60) : ch
    })
    .join('')
}

const KATAKANA_LABELS: Record<string, string> = {
  wa: 'ワ・ヲ・ン',
}

function buildGroups(script: Script, raws: RawGroup[]): KanaGroup[] {
  const prefix = script === 'hiragana' ? 'h' : 'k'
  return raws.map((raw) => {
    const items: KanaItem[] = []
    const groupId = `${prefix}:${raw.key}`
    const rows = raw.rows.map((row) =>
      row.map((cell) => {
        if (!cell) return null
        const [kanaRaw, ...romaji] = cell
        const kana = script === 'katakana' ? toKatakana(kanaRaw) : kanaRaw
        const item: KanaItem = { id: kana, kana, romaji, script, groupId }
        items.push(item)
        return item.id
      }),
    )
    let label = raw.label
    if (script === 'katakana') label = KATAKANA_LABELS[raw.key] ?? toKatakana(raw.label)
    return { id: groupId, script, label, rows, items, targetMs: raw.multi ? 2500 : 1500 }
  })
}

export const KANA_GROUPS: KanaGroup[] = [
  ...buildGroups('hiragana', HIRAGANA_GROUPS),
  ...buildGroups('katakana', [...HIRAGANA_GROUPS, KATAKANA_EXTENDED]),
]

export const KANA_ITEMS: KanaItem[] = KANA_GROUPS.flatMap((g) => g.items)

export const KANA_BY_ID: Map<string, KanaItem> = new Map(KANA_ITEMS.map((k) => [k.id, k]))

export const GROUP_BY_ID: Map<string, KanaGroup> = new Map(KANA_GROUPS.map((g) => [g.id, g]))

export const HIRAGANA_GROUP_COUNT = HIRAGANA_GROUPS.length
