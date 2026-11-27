/**
 * Pour chaque lettre : deux mots du Coran où on l'entend (la lettre travaillée est entre
 * crochets, pour la colorer), et la partie de la langue qui travaille, vue de dessus.
 * À faire relire par l'enseignante.
 */

export const WORDS: Readonly<Record<string, readonly string[]>> = {
  alif: ['قَ[ا]لَ', 'كِتَ[ا]بٌ'],
  'waw-madd': ['نُ[و]حٌ', 'يَقُ[و]لُونَ'],
  'ya-madd': ['فِ[ي]هِ', 'الرَّحِ[ي]مِ'],
  hamza: ['[أَ]حَدٌ', '[أَ]كْبَرُ'],
  ha2: ['[هُ]دًى', 'اللَّ[هُ]'],
  ayn: ['[عَ]لِيمٌ', 'نَ[عْ]بُدُ'],
  ha: ['الْ[حَ]مْدُ', 'رَ[حِ]يمٌ'],
  ghayn: ['[غَ]فُورٌ', 'الْمَ[غْ]ضُوبِ'],
  kha: ['[خَ]لَقَ', '[خَ]يْرٌ'],
  qaf: ['[قُ]لْ', 'الْحَ[قُّ]'],
  kaf: ['[كِ]تَابٌ', 'رَبِّ[كَ]'],
  jim: ['[جَ]عَلَ', 'الْ[جَ]نَّةَ'],
  shin: ['[شَ]يْءٍ', 'ال[شَّ]مْسُ'],
  ya: ['[يَ]وْمِ', '[يَ]عْلَمُ'],
  dad: ['ال[ضَّ]الِّينَ', 'الْأَرْ[ضِ]'],
  lam: ['[لَ]هُمْ', 'قُ[لْ]'],
  nun: ['[نَ]عْبُدُ', 'مِ[نْ]'],
  ra: ['[رَ]بِّ', 'نُو[رٌ]'],
  ta: ['[تَ]بَارَكَ', 'كُنْ[تُ]مْ'],
  dal: ['ال[دِّ]ينِ', 'أَحَ[دٌ]'],
  tta: ['الصِّرَا[طَ]', '[طَ]يِّبَةً'],
  tha: ['[ثُ]مَّ', 'كَ[ثِ]يرًا'],
  dhal: ['الَّ[ذِ]ينَ', 'إِ[ذَ]ا'],
  zza: ['[ظَ]لَمُوا', 'عَ[ظِ]يمٌ'],
  sin: ['بِ[سْ]مِ', 'النَّا[سِ]'],
  zay: ['[زَ]يْتُونٍ', 'الْعَ[زِ]يزُ'],
  sad: ['ال[صِّ]رَاطَ', '[صَ]بَرُوا'],
  fa: ['[فِ]ي', 'الْ[فَ]لَقِ'],
  ba: ['[بِ]سْمِ', 'رَ[بِّ]'],
  mim: ['[مِ]نْ', 'الْحَ[مْ]دُ'],
  waw: ['[وَ]لَا', 'يَ[وْ]مِ'],
  ghunna: ['إِ[نَّ]', 'ثُ[مَّ]'],
}

/** un mot découpé : avant, la lettre travaillée, après */
export function splitWord(word: string): { before: string; letter: string; after: string } {
  const m = /^(.*)\[(.+)\](.*)$/u.exec(word)
  if (!m) return { before: word, letter: '', after: '' }
  return { before: m[1]!, letter: m[2]!, after: m[3]! }
}

export const plainWord = (word: string) => word.replace(/[[\]]/g, '')

/** partie de la langue qui travaille, vue de dessus */
export type TonguePart = 'tip' | 'edges' | 'side' | 'middle' | 'back'

export const TONGUE_PART: Readonly<Record<string, TonguePart>> = {
  'ya-madd': 'middle',
  qaf: 'back',
  kaf: 'back',
  jim: 'middle',
  shin: 'middle',
  ya: 'middle',
  dad: 'side',
  lam: 'edges',
  nun: 'tip',
  ra: 'tip',
  ta: 'tip',
  dal: 'tip',
  tta: 'tip',
  tha: 'tip',
  dhal: 'tip',
  zza: 'tip',
  sin: 'tip',
  zay: 'tip',
  sad: 'tip',
}

export const TONGUE_PART_LABEL: Readonly<Record<TonguePart, string>> = {
  tip: 'La pointe de la langue',
  edges: 'La pointe et les bords avant',
  side: 'Un bord de la langue (ou les deux)',
  middle: 'Le milieu de la langue',
  back: 'Le fond de la langue',
}
