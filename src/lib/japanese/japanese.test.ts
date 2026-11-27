import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { beforeAll, describe, expect, it } from 'vitest'
import { matchTokens, tokensRomaji } from '../wordMatch'
import { analyzeLyrics, lineTypingTokens, uniqueWords } from './analyze'
import { Dictionary } from './dictionary'
import { furiganaParts, toHiragana } from './text'
import { buildTokenizer, type KuromojiTokenizer } from './tokenizer'

let tokenizer: KuromojiTokenizer

beforeAll(async () => {
  const dir = join(process.cwd(), 'node_modules', 'kuromoji', 'dict')
  tokenizer = await buildTokenizer(async (file) => {
    const buf = gunzipSync(readFileSync(join(dir, file)))
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  })
}, 60_000)

describe('text helpers', () => {
  it('converts katakana to hiragana', () => {
    expect(toHiragana('ラーメン')).toBe('らーめん')
  })

  it('puts furigana only above kanji', () => {
    expect(furiganaParts('走っ', 'ハシッ')).toEqual([{ text: '走', ruby: 'はし' }, { text: 'っ' }])
    expect(furiganaParts('お願い', 'おねがい')).toEqual([{ text: 'お' }, { text: '願', ruby: 'ねが' }, { text: 'い' }])
    expect(furiganaParts('今日', 'きょう')).toEqual([{ text: '今日', ruby: 'きょう' }])
    expect(furiganaParts('すごい', 'すごい')).toEqual([{ text: 'すごい' }])
  })
})

describe('analyzeLyrics', () => {
  it('finds readings, dictionary forms and content words', () => {
    const [line] = analyzeLyrics('僕は君の名前を呼んだ', tokenizer)
    const surfaces = line.tokens.map((t) => t.surface)
    expect(surfaces.join('')).toBe('僕は君の名前を呼んだ')
    const yon = line.tokens.find((t) => t.surface === '呼ん')!
    expect(yon.base).toBe('呼ぶ')
    expect(yon.baseReading).toBe('よぶ')
    expect(line.tokens.find((t) => t.surface === 'は')!.isContent).toBe(false)
    const words = uniqueWords([line]).map((w) => w.key)
    expect(words).toEqual(expect.arrayContaining(['僕|ぼく', '君|きみ', '名前|なまえ', '呼ぶ|よぶ']))
  })

  it('applies reading overrides', () => {
    const [line] = analyzeLyrics('本気で走る', tokenizer, { 本気: 'まじ' })
    expect(line.tokens[0].reading).toBe('まじ')
  })

  it('keeps empty lines and skips latin text from vocabulary', () => {
    const lines = analyzeLyrics('Hello 世界\n\n明日', tokenizer)
    expect(lines).toHaveLength(3)
    expect(lines[1].tokens).toHaveLength(0)
    expect(uniqueWords(lines).map((w) => w.word)).toEqual(['世界', '明日'])
  })

  it('builds a typeable line where は is read "wa"', () => {
    const [line] = analyzeLyrics('僕は走る', tokenizer)
    const tokens = lineTypingTokens(line)
    expect(tokensRomaji(tokens)).toBe('bokuwahashiru')
    expect(matchTokens('bokuwahashiru', tokens).result).toBe('exact')
    expect(matchTokens('bokuhahashiru', tokens).result).toBe('exact')
    expect(matchTokens('bokuwa', tokens).preview).toBe('ぼくは')
  })
})

describe('Dictionary', () => {
  const dict = new Dictionary({
    version: 'test',
    entries: [
      [['名前'], ['なまえ'], 'name', 1],
      [['君'], ['きみ'], 'you', 1],
      [['君'], ['くん'], 'Mr (junior)', 1],
      [[], ['すごい'], 'amazing', 1],
    ],
  })

  it('prefers the entry with the matching reading', () => {
    expect(dict.lookup('君', 'くん')?.gloss).toBe('Mr (junior)')
    expect(dict.lookup('君', 'きみ')?.gloss).toBe('you')
  })

  it('finds kana-only words and returns undefined for unknown ones', () => {
    expect(dict.lookup('すごい')?.gloss).toBe('amazing')
    expect(dict.lookup('ないもの')).toBeUndefined()
  })
})
