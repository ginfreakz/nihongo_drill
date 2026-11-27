// Minimal typings for the kuromoji internals we use directly (see tokenizer.ts).

export interface IpadicFeatures {
  word_id: number
  word_type: 'KNOWN' | 'UNKNOWN'
  word_position: number
  surface_form: string
  pos: string
  pos_detail_1: string
  pos_detail_2: string
  pos_detail_3: string
  conjugated_type: string
  conjugated_form: string
  basic_form: string
  reading?: string
  pronunciation?: string
}

export interface KuromojiDictionaries {
  loadTrie(base: Int32Array, check: Int32Array): void
  loadTokenInfoDictionaries(tokenInfo: Uint8Array, pos: Uint8Array, targetMap: Uint8Array): void
  loadConnectionCosts(cc: Int16Array): void
  loadUnknownDictionaries(
    unk: Uint8Array,
    unkPos: Uint8Array,
    unkMap: Uint8Array,
    catMap: Uint8Array,
    compatCatMap: Uint32Array,
    invokeDef: Uint8Array,
  ): void
}

export interface KuromojiTokenizer {
  tokenize(text: string): IpadicFeatures[]
}
