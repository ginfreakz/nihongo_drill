import { KANA_BY_ID } from './kana'

export interface Mnemonic {
  emoji: string
  /** Short memory hook in Indonesian, based on the character's shape */
  hint: string
  /** Example word (must exist in WORDS) that starts with / features this kana */
  word?: string
}

/** Original mnemonics for the basic kana. Dakuten, yōon and extended kana are derived (see getMnemonic). */
const BASE: Record<string, Mnemonic> = {
  // ── Hiragana ──
  あ: { emoji: '😲', hint: 'Salib dengan lingkaran besar: orang kaget "Aaah!" melihat bola menggelinding.', word: 'ありがとう' },
  い: { emoji: '🐟', hint: 'Dua garis berdiri berdampingan seperti dua ekor Ikan.', word: 'いくぞ' },
  う: { emoji: '🐛', hint: 'Ulat kecil (garis atas) melengkung di atas daun: "Uler!"', word: 'うそ' },
  え: { emoji: '🦢', hint: 'Bebek berenang lalu berbelok tajam: "Eh?"', word: 'えがお' },
  お: { emoji: '🏌️', hint: 'Mirip あ, tapi ada titik terbang di kanan: bola golf lepas, "Oh!"', word: 'おはよう' },
  か: { emoji: '🪓', hint: 'Kapak dengan percikan di sampingnya: "Ka!"', word: 'かわいい' },
  き: { emoji: '🔑', hint: 'Kunci (Key) dengan dua gerigi di atas.', word: 'きれい' },
  く: { emoji: '🐦', hint: 'Paruh burung yang terbuka: "Kuk-kuk!"', word: 'くん' },
  け: { emoji: '🎸', hint: 'Tiang kiri dan gitar di kanan: "Kecrek!"', word: 'けんか' },
  こ: { emoji: '🎏', hint: 'Dua ikan Koi berenang sejajar.', word: 'こわい' },
  さ: { emoji: '⚔️', hint: 'Wajah Samurai dengan pedang menyilang di atasnya.', word: 'さくら' },
  し: { emoji: '🎣', hint: 'Kail pancing; "Shhh…" diam menunggu ikan.', word: 'しらない' },
  す: { emoji: '🍥', hint: 'Garis dengan gulungan seperti narutomaki di Sushi.', word: 'すごい' },
  せ: { emoji: '🧛', hint: 'Mulut dengan taring vampir: "Seram!"', word: 'せんせい' },
  そ: { emoji: '🍜', hint: 'Zig-zag seperti mi Soba yang diseruput.', word: 'そう' },
  た: { emoji: '✍️', hint: 'Huruf "t" dan "a" kecil berdampingan: "ta".', word: 'たすけて' },
  ち: { emoji: '📸', hint: 'Seperti angka 5 terbalik, orang tersenyum "Cheese!": chi.', word: 'ちがう' },
  つ: { emoji: '🌊', hint: 'Satu ombak Tsunami yang melengkung.', word: 'つよい' },
  て: { emoji: '🖐️', hint: 'Tangan melambai (te = tangan dalam bahasa Jepang).', word: 'てんさい' },
  と: { emoji: '🦶', hint: 'Jempol kaki (Toe) yang tertusuk duri.', word: 'ともだち' },
  な: { emoji: '🙏', hint: 'Orang berdoa di samping salib, simpul di kanan: "Na…"', word: 'なに' },
  に: { emoji: '🦵', hint: 'Lutut (Knee) di samping dua garis: "ni".', word: 'にんげん' },
  ぬ: { emoji: '🍝', hint: 'Mi (Noodle) kusut dengan lingkaran di ujungnya.', word: 'いぬ' },
  ね: { emoji: '🐈', hint: 'Kucing (Neko) duduk dengan ekor melingkar.', word: 'ねこ' },
  の: { emoji: '🚫', hint: 'Satu lingkaran dengan garis miring, seperti tanda larangan "No!"', word: 'おのれ' },
  は: { emoji: '😂', hint: 'Tiang di kiri, orang tertawa di kanan: "Ha-ha!"', word: 'はやく' },
  ひ: { emoji: '😁', hint: 'Mulut tersenyum lebar: "Hihihi!"', word: 'ひみつ' },
  ふ: { emoji: '🗻', hint: 'Gunung Fuji dengan awan beterbangan di sekitarnya.', word: 'ふざけるな' },
  へ: { emoji: '⛰️', hint: 'Bukit kecil: "Heh?" sambil mendaki.', word: 'へんたい' },
  ほ: { emoji: '🎅', hint: 'Mirip は tapi ada garis ekstra di atas: Santa tertawa "Ho-ho!"', word: 'ほんとう' },
  ま: { emoji: '👩', hint: 'Mama dengan dua garis jepit rambut dan sanggul di bawah.', word: 'まほう' },
  み: { emoji: '🎵', hint: 'Seperti angka 21 yang ditulis bersambung: nada "Mi".', word: 'みんな' },
  む: { emoji: '🐄', hint: 'Sapi melenguh "Muu" dengan ekor melingkar dan tanduk.', word: 'むり' },
  め: { emoji: '👁️', hint: 'Mata (me = mata) dengan bulu mata menyilang.', word: 'ゆめ' },
  も: { emoji: '🪝', hint: 'Kail pancing dengan dua umpan: "More fish!"', word: 'もちろん' },
  や: { emoji: '🐃', hint: 'Yak dengan tanduk mencuat ke samping.', word: 'やめて' },
  ゆ: { emoji: '🐠', hint: 'Ikan yang terkurung kail: "Yuk, tangkap!"', word: 'ゆうき' },
  よ: { emoji: '🪀', hint: 'Yo-yo yang tergantung di tali.', word: 'よし' },
  ら: { emoji: '🧢', hint: 'Rapper dengan topi miring dan perut buncit.', word: 'さくら' },
  り: { emoji: '🌾', hint: 'Dua batang padi (Rice) berdiri tegak.', word: 'むり' },
  る: { emoji: '🛣️', hint: 'Rute berkelok yang berakhir di bundaran.', word: 'わるい' },
  れ: { emoji: '🏃', hint: 'Orang berlari menendang ke belakang: "Re-lari!"', word: 'これ' },
  ろ: { emoji: '🛤️', hint: 'Seperti る tapi tanpa bundaran: jalan (Road) lurus terus.', word: 'こころ' },
  わ: { emoji: '😮', hint: 'Mirip ね, tapi ekornya hilang: "Wah!", kucingnya kabur.', word: 'わたし' },
  を: { emoji: '🤸', hint: 'Akrobat terlilit: "Whoa!" Partikel objek, dibaca "o".' },
  ん: { emoji: '🎶', hint: 'Seperti huruf "n" tulisan tangan.', word: 'せんぱい' },

  // ── Katakana ──
  ア: { emoji: '🪓', hint: 'Kapak (Axe) dengan gagang miring: "A".', word: 'アニメ' },
  イ: { emoji: '🦅', hint: 'Elang (Eagle) bertengger di dahan: "I".', word: 'イケメン' },
  ウ: { emoji: '🎩', hint: 'Seperti う tapi kotak: "U" dengan topi.', word: 'ウルトラ' },
  エ: { emoji: '🛗', hint: 'Seperti tiang Elevator: "E".', word: 'エネルギー' },
  オ: { emoji: '🙆', hint: 'Orang terkejut merentangkan tangan: "Oh!"', word: 'オタク' },
  カ: { emoji: '🪓', hint: 'Sama seperti か tanpa percikan: "Ka".', word: 'カラオケ' },
  キ: { emoji: '🔑', hint: 'Kunci (Key) dengan dua gerigi, seperti き tanpa lengkung bawah.', word: 'キック' },
  ク: { emoji: '🐦', hint: 'Paruh burung dari samping: "Ku".', word: 'クラス' },
  ケ: { emoji: '🔪', hint: 'Seperti huruf K yang miring: "Ke".', word: 'ケーキ' },
  コ: { emoji: '📦', hint: 'Sudut Kotak yang terbuka: "Ko".', word: 'コーヒー' },
  サ: { emoji: '⚔️', hint: 'Seperti さ: Samurai dengan dua pedang.', word: 'サッカー' },
  シ: { emoji: '😊', hint: 'Dua titik di KIRI, garis naik dari bawah: wajah tersenyum menyamping, "She".', word: 'シェフ' },
  ス: { emoji: '🤸', hint: 'Orang meluncur seperti pemain Ski: "Su".', word: 'スキル' },
  セ: { emoji: '🧛', hint: 'Seperti せ versi kaku: "Se".', word: 'セーラー' },
  ソ: { emoji: '🪡', hint: 'Satu titik dan garis TURUN dari atas: menjahit (Sew).', word: 'ソード' },
  タ: { emoji: '🏷️', hint: 'Seperti ク dengan garis tengah: label Tag, "Ta".', word: 'タイム' },
  チ: { emoji: '📣', hint: 'Cheerleader memegang tongkat: "Chi".', word: 'チーム' },
  ツ: { emoji: '🌊', hint: 'Dua titik di ATAS, garis turun: Tsunami datang dari atas.', word: 'ツンデレ' },
  テ: { emoji: '📡', hint: 'Antena Televisi: "Te".', word: 'テレビ' },
  ト: { emoji: '🗿', hint: 'Tiang Totem dengan satu cabang: "To".', word: 'トマト' },
  ナ: { emoji: '🔪', hint: 'Pisau (kNife) menyilang: "Na".', word: 'ナイフ' },
  ニ: { emoji: '✌️', hint: 'Dua garis: ni = dua.', word: 'ニンジャ' },
  ヌ: { emoji: '🥢', hint: 'Sumpit menjepit mi (Noodle): "Nu".', word: 'ヌードル' },
  ネ: { emoji: '🕸️', hint: 'Seperti ね tanpa ekor: jaring (Net).', word: 'ネット' },
  ノ: { emoji: '🚫', hint: 'Satu garis miring: "No!"', word: 'ノート' },
  ハ: { emoji: '🏠', hint: 'Dua garis seperti atap: "Ha".', word: 'ハート' },
  ヒ: { emoji: '🪑', hint: 'Orang duduk menyeringai: "Hi!"', word: 'ヒーロー' },
  フ: { emoji: '💨', hint: 'Seperti ふ yang disederhanakan: angin "Fuu".', word: 'フルーツ' },
  ヘ: { emoji: '⛰️', hint: 'Sama persis dengan へ: bukit, "He".', word: 'ヘルプ' },
  ホ: { emoji: '🏥', hint: 'Tanda plus rumah sakit (Hospital) dengan dua kaki: "Ho".', word: 'ホテル' },
  マ: { emoji: '👩', hint: 'Mama menunduk memberi salam: "Ma".', word: 'マンガ' },
  ミ: { emoji: '🍡', hint: 'Tiga garis miring (mi = tiga, mittsu).', word: 'ミルク' },
  ム: { emoji: '🐄', hint: 'Hidung sapi: "Muu".', word: 'ムービー' },
  メ: { emoji: '❌', hint: 'Tanda silang: "Me"-ncoret.', word: 'メイド' },
  モ: { emoji: '🪝', hint: 'Seperti も tanpa lengkungan: "Mo".', word: 'モンスター' },
  ヤ: { emoji: '🐃', hint: 'Seperti や: Yak, "Ya".', word: 'ヤンデレ' },
  ユ: { emoji: '🧲', hint: 'Huruf U yang kotak dan terbalik: "Yu".', word: 'ユーザー' },
  ヨ: { emoji: '🪜', hint: 'Seperti huruf E terbalik: "Yo".', word: 'ヨーグルト' },
  ラ: { emoji: '🧢', hint: 'Seperti ら versi kotak: "Ra".', word: 'ラーメン' },
  リ: { emoji: '🌾', hint: 'Sama seperti り: dua batang padi.', word: 'リーダー' },
  ル: { emoji: '🌱', hint: 'Dua akar (Root) tumbuh ke bawah: "Ru".', word: 'ルール' },
  レ: { emoji: '📐', hint: 'Seperti huruf L yang condong: "Re".', word: 'レベル' },
  ロ: { emoji: '🤖', hint: 'Kepala Robot yang kotak: "Ro".', word: 'ロボット' },
  ワ: { emoji: '🍷', hint: 'Seperti ウ tanpa topi: gelas Wine, "Wa".', word: 'ワールド' },
  ヲ: { emoji: '🤸', hint: 'Mirip ラ dengan garis ekstra. Jarang dipakai; dibaca "o".' },
  ン: { emoji: '📈', hint: 'Satu titik dan garis NAIK dari bawah (kebalikan dari ソ).', word: 'ライン' },
}

const SMALL_Y = new Set(['ゃ', 'ゅ', 'ょ', 'ャ', 'ュ', 'ョ'])
const SMALL_VOWEL = new Set(['ァ', 'ィ', 'ゥ', 'ェ', 'ォ'])

function romajiOf(kana: string): string {
  return KANA_BY_ID.get(kana)?.romaji[0] ?? kana
}

/** Returns a mnemonic for any kana in the drill, deriving dakuten / yōon / extended ones from the basics. */
export function getMnemonic(kana: string): Mnemonic | undefined {
  if (BASE[kana]) return BASE[kana]

  // Two-character combinations: yōon (きゃ) and extended katakana (ファ)
  if (kana.length === 2) {
    const [first, second] = Array.from(kana)
    const base = getMnemonic(first)
    const r = romajiOf(kana)
    if (SMALL_Y.has(second)) {
      return {
        emoji: base?.emoji ?? '🔗',
        hint: `${first} (${romajiOf(first)}) + ${second} kecil → "${r}". Huruf kecil menggabungkan bunyinya jadi satu ketukan.`,
      }
    }
    if (SMALL_VOWEL.has(second)) {
      return {
        emoji: base?.emoji ?? '🔗',
        hint: `${first} (${romajiOf(first)}) + ${second} kecil → "${r}". Dipakai untuk bunyi kata serapan asing.`,
      }
    }
  }

  // Dakuten (゛) / handakuten (゜): decompose to the base character
  const decomposed = kana.normalize('NFD')
  if (decomposed.length === 2) {
    const base = decomposed[0]
    const mark = decomposed[1]
    const baseM = BASE[base]
    const rule =
      mark === '゚'
        ? 'Maru ゜ (lingkaran kecil) mengubah h → p.'
        : 'Tenten ゛ (dua titik) membuat bunyinya "berat": k→g, s→z, t→d, h→b.'
    return {
      emoji: baseM?.emoji ?? '✨',
      hint: `${base} (${romajiOf(base)}) + ${mark === '゚' ? '゜' : '゛'} → "${romajiOf(kana)}". ${rule}`,
      word: undefined,
    }
  }
  return undefined
}

export const MNEMONIC_KANA = Object.keys(BASE)
export const MNEMONIC_WORDS = Object.values(BASE)
  .map((m) => m.word)
  .filter((w): w is string => !!w)
