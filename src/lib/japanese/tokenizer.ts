import DynamicDictionaries from 'kuromoji/src/dict/DynamicDictionaries.js'
import Tokenizer from 'kuromoji/src/Tokenizer.js'
import type { KuromojiDictionaries, KuromojiTokenizer } from './kuromoji'

export type { IpadicFeatures, KuromojiTokenizer } from './kuromoji'

/** Loads one dictionary file (e.g. "base.dat.gz") and returns its *decompressed* bytes. */
export type BufferLoader = (file: string) => Promise<ArrayBuffer>

const FILES = [
  'base', 'check', 'tid', 'tid_pos', 'tid_map', 'cc',
  'unk', 'unk_pos', 'unk_map', 'unk_char', 'unk_compat', 'unk_invoke',
].map((n) => `${n}.dat.gz`)

/**
 * Builds a kuromoji tokenizer. This re-implements kuromoji's DictionaryLoader without Node's
 * `path` module so it runs in the browser and in tests with the same code.
 */
export async function buildTokenizer(load: BufferLoader): Promise<KuromojiTokenizer> {
  const b = await Promise.all(FILES.map(load))
  const dic = new DynamicDictionaries() as KuromojiDictionaries
  dic.loadTrie(new Int32Array(b[0]), new Int32Array(b[1]))
  dic.loadTokenInfoDictionaries(new Uint8Array(b[2]), new Uint8Array(b[3]), new Uint8Array(b[4]))
  dic.loadConnectionCosts(new Int16Array(b[5]))
  dic.loadUnknownDictionaries(
    new Uint8Array(b[6]),
    new Uint8Array(b[7]),
    new Uint8Array(b[8]),
    new Uint8Array(b[9]),
    new Uint32Array(b[10]),
    new Uint8Array(b[11]),
  )
  return new Tokenizer(dic) as KuromojiTokenizer
}

function isGzip(buf: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buf, 0, Math.min(2, buf.byteLength))
  return bytes[0] === 0x1f && bytes[1] === 0x8b
}

/**
 * Browser loader. Some hosts serve .gz files with Content-Encoding: gzip, in which case the
 * browser already decompressed them, so we only gunzip when the gzip magic bytes are present.
 */
export function browserLoader(basePath: string): BufferLoader {
  return async (file) => {
    const res = await fetch(basePath + file)
    if (!res.ok) throw new Error(`Gagal memuat kamus (${file}): ${res.status}`)
    const buf = await res.arrayBuffer()
    if (!isGzip(buf)) return buf
    const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Response(stream).arrayBuffer()
  }
}

let tokenizerPromise: Promise<KuromojiTokenizer> | null = null

/** Lazily loads the tokenizer once (≈17 MB of dictionary, cached by the service worker). */
export function getTokenizer(): Promise<KuromojiTokenizer> {
  tokenizerPromise ??= buildTokenizer(browserLoader(`${import.meta.env.BASE_URL}kuromoji/`)).catch((e) => {
    tokenizerPromise = null
    throw e
  })
  return tokenizerPromise
}
