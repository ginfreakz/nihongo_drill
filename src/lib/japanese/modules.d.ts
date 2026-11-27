// Ambient declarations for kuromoji internals; the precise types live in ./kuromoji.d.ts
// and are applied in tokenizer.ts (ambient modules can't import relative paths).

declare module 'kuromoji/src/dict/DynamicDictionaries.js' {
  const DynamicDictionaries: new () => unknown
  export default DynamicDictionaries
}

declare module 'kuromoji/src/Tokenizer.js' {
  const Tokenizer: new (dic: unknown) => unknown
  export default Tokenizer
}
