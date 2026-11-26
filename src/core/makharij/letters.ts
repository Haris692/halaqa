/**
 * Points de sortie des lettres (makhārij al-ḥurūf), selon le classement d'Ibn al-Jazarī :
 * 17 points répartis en 5 zones (la cavité, la gorge, la langue, les lèvres, le nez).
 * Données pures : la bouche 3D (features/makharij) les illustre.
 */

export type Region = 'jawf' | 'halq' | 'lisan' | 'shafatan' | 'khayshum'

export interface Makhraj {
  /** numéro de 1 à 17 */
  n: number
  region: Region
  /** nom arabe du point de sortie */
  ar: string
  /** où, en quelques mots */
  title: string
}

export interface Letter {
  id: string
  /** lettre affichée (avec sukūn pour les lettres de prolongation) */
  char: string
  /** nom arabe de la lettre */
  nameAr: string
  /** nom en lettres latines */
  name: string
  makhraj: number
  /** comment placer la langue, les lèvres ou la gorge */
  how: string
  /** lettre emphatique (isti'lā' / tafkhīm) */
  heavy?: boolean
  /** lettre de qalqala */
  qalqala?: boolean
  /** son du nez (ghunna) */
  ghunna?: boolean
}

export const REGIONS: readonly { id: Region; ar: string; label: string }[] = [
  { id: 'jawf', ar: 'الجَوْف', label: 'La cavité' },
  { id: 'halq', ar: 'الحَلْق', label: 'La gorge' },
  { id: 'lisan', ar: 'اللِّسَان', label: 'La langue' },
  { id: 'shafatan', ar: 'الشَّفَتَان', label: 'Les lèvres' },
  { id: 'khayshum', ar: 'الخَيْشُوم', label: 'Le nez' },
]

export const MAKHARIJ: readonly Makhraj[] = [
  { n: 1, region: 'jawf', ar: 'الجَوْف', title: 'Le vide de la bouche et de la gorge' },
  { n: 2, region: 'halq', ar: 'أَقْصَى الحَلْق', title: 'Le fond de la gorge (le plus près de la poitrine)' },
  { n: 3, region: 'halq', ar: 'وَسَطُ الحَلْق', title: 'Le milieu de la gorge' },
  { n: 4, region: 'halq', ar: 'أَدْنَى الحَلْق', title: 'Le haut de la gorge (le plus près de la bouche)' },
  { n: 5, region: 'lisan', ar: 'أَقْصَى اللِّسَان', title: 'Le fond de la langue contre le voile du palais' },
  { n: 6, region: 'lisan', ar: 'أَقْصَى اللِّسَان', title: 'Le fond de la langue, un peu plus en avant, contre le palais' },
  { n: 7, region: 'lisan', ar: 'وَسَطُ اللِّسَان', title: 'Le milieu de la langue contre le milieu du palais' },
  { n: 8, region: 'lisan', ar: 'حَافَّةُ اللِّسَان', title: 'Le bord de la langue contre les molaires du haut' },
  { n: 9, region: 'lisan', ar: 'أَدْنَى حَافَّتَيِ اللِّسَان', title: 'Les bords avant de la langue contre la gencive du haut' },
  { n: 10, region: 'lisan', ar: 'طَرَفُ اللِّسَان', title: 'La pointe de la langue contre la gencive des incisives du haut' },
  { n: 11, region: 'lisan', ar: 'طَرَفُ اللِّسَان مَعَ ظَهْرِه', title: 'La pointe et le dessus de la langue, un peu en arrière' },
  { n: 12, region: 'lisan', ar: 'طَرَفُ اللِّسَان مَعَ أُصُولِ الثَّنَايَا العُلْيَا', title: 'La pointe de la langue contre la racine des incisives du haut' },
  { n: 13, region: 'lisan', ar: 'طَرَفُ اللِّسَان مَعَ أَطْرَافِ الثَّنَايَا العُلْيَا', title: 'La pointe de la langue contre le bout des incisives du haut' },
  { n: 14, region: 'lisan', ar: 'طَرَفُ اللِّسَان فَوْقَ الثَّنَايَا السُّفْلَى', title: 'La pointe de la langue juste derrière les incisives du bas' },
  { n: 15, region: 'shafatan', ar: 'بَطْنُ الشَّفَةِ السُّفْلَى مَعَ أَطْرَافِ الثَّنَايَا العُلْيَا', title: "L'intérieur de la lèvre du bas contre le bout des incisives du haut" },
  { n: 16, region: 'shafatan', ar: 'الشَّفَتَان', title: 'Entre les deux lèvres' },
  { n: 17, region: 'khayshum', ar: 'الخَيْشُوم', title: 'La cavité du nez' },
]

export const LETTERS: readonly Letter[] = [
  // 1 — la cavité
  { id: 'alif', char: 'ا', nameAr: 'أَلِف', name: 'alif (ā)', makhraj: 1, how: "Bouche ouverte, langue posée au fond. L'air sort sans rien toucher : la voix s'allonge après une fatḥa." },
  { id: 'waw-madd', char: 'وْ', nameAr: 'وَاو مَدّ', name: 'wāw de prolongation (ū)', makhraj: 1, how: "Lèvres arrondies sans se toucher, rien ne bloque l'air : la voix s'allonge après une ḍamma." },
  { id: 'ya-madd', char: 'يْ', nameAr: 'يَاء مَدّ', name: 'yā’ de prolongation (ī)', makhraj: 1, how: "Le milieu de la langue monte sans toucher le palais, l'air passe librement : la voix s'allonge après une kasra." },
  // 2–4 — la gorge
  { id: 'hamza', char: 'ء', nameAr: 'هَمْزَة', name: 'hamza', makhraj: 2, how: "Tout au fond de la gorge : les cordes vocales se ferment puis s'ouvrent d'un coup. La langue reste au repos." },
  { id: 'ha2', char: 'ه', nameAr: 'هَاء', name: 'hā’', makhraj: 2, how: "Tout au fond de la gorge, au même endroit que la hamza, mais sans fermer : un souffle léger et chaud." },
  { id: 'ayn', char: 'ع', nameAr: 'عَيْن', name: 'ʿayn', makhraj: 3, how: "Le milieu de la gorge se resserre (la racine de la langue recule vers la paroi), la voix passe en vibrant." },
  { id: 'ha', char: 'ح', nameAr: 'حَاء', name: 'ḥā’', makhraj: 3, how: "Même endroit que le ʿayn, au milieu de la gorge, mais sans voix : un souffle serré, sans raclement." },
  { id: 'ghayn', char: 'غ', nameAr: 'غَيْن', name: 'ghayn', makhraj: 4, how: "Le haut de la gorge, près de la luette : le fond de la langue monte et laisse un passage étroit, avec la voix.", heavy: true },
  { id: 'kha', char: 'خ', nameAr: 'خَاء', name: 'khā’', makhraj: 4, how: "Même endroit que le ghayn, en haut de la gorge, mais sans voix : l'air frotte près de la luette.", heavy: true },
  // 5–14 — la langue
  { id: 'qaf', char: 'ق', nameAr: 'قَاف', name: 'qāf', makhraj: 5, how: "Le fond de la langue se colle au voile du palais (la partie molle, juste avant la luette), puis se détache.", heavy: true, qalqala: true },
  { id: 'kaf', char: 'ك', nameAr: 'كَاف', name: 'kāf', makhraj: 6, how: "Le fond de la langue, un peu plus en avant que pour le qāf, touche le palais là où il devient dur ; un souffle sort." },
  { id: 'jim', char: 'ج', nameAr: 'جِيم', name: 'jīm', makhraj: 7, how: "Le milieu de la langue se colle au milieu du palais, puis se détache (qalqala quand il est sākin).", qalqala: true },
  { id: 'shin', char: 'ش', nameAr: 'شِين', name: 'shīn', makhraj: 7, how: "Le milieu de la langue s'approche du milieu du palais sans le toucher : l'air se répand dans la bouche (tafashshī)." },
  { id: 'ya', char: 'ي', nameAr: 'يَاء', name: 'yā’', makhraj: 7, how: "Le milieu de la langue monte vers le milieu du palais, en laissant un passage plus large que pour le shīn." },
  { id: 'dad', char: 'ض', nameAr: 'ضَاد', name: 'ḍād', makhraj: 8, how: "Un bord de la langue (le gauche est le plus facile, ou les deux) s'appuie contre les molaires du haut ; le dos de la langue se relève vers le palais.", heavy: true },
  { id: 'lam', char: 'ل', nameAr: 'لَام', name: 'lām', makhraj: 9, how: "Les bords avant de la langue jusqu'à la pointe touchent la gencive du haut, d'une prémolaire à l'autre ; l'air passe sur les côtés." },
  { id: 'nun', char: 'ن', nameAr: 'نُون', name: 'nūn', makhraj: 10, how: "La pointe de la langue touche la gencive des incisives du haut, un peu en avant du lām. Le son passe aussi par le nez (ghunna).", ghunna: true },
  { id: 'ra', char: 'ر', nameAr: 'رَاء', name: 'rā’', makhraj: 11, how: "La pointe de la langue avec un peu de son dessus touche la gencive, légèrement en arrière du nūn. Une seule vibration légère, sans rouler." },
  { id: 'ta', char: 'ت', nameAr: 'تَاء', name: 'tā’', makhraj: 12, how: "La pointe de la langue se colle à la racine des incisives du haut (là où la dent sort de la gencive), puis se détache avec un souffle." },
  { id: 'dal', char: 'د', nameAr: 'دَال', name: 'dāl', makhraj: 12, how: "Même endroit que le tā’ : la pointe contre la racine des incisives du haut, avec la voix et sans souffle (qalqala quand il est sākin).", qalqala: true },
  { id: 'tta', char: 'ط', nameAr: 'طَاء', name: 'ṭā’', makhraj: 12, how: "La pointe contre la racine des incisives du haut, et tout le dos de la langue se relève vers le palais (itbāq) : son plein.", heavy: true, qalqala: true },
  { id: 'tha', char: 'ث', nameAr: 'ثَاء', name: 'thā’', makhraj: 13, how: "La pointe de la langue touche le bout des incisives du haut (elle dépasse à peine) ; l'air souffle entre la langue et les dents." },
  { id: 'dhal', char: 'ذ', nameAr: 'ذَال', name: 'dhāl', makhraj: 13, how: "Même endroit que le thā’, la pointe contre le bout des incisives du haut, mais avec la voix." },
  { id: 'zza', char: 'ظ', nameAr: 'ظَاء', name: 'ẓā’', makhraj: 13, how: "La pointe contre le bout des incisives du haut, et le dos de la langue se relève vers le palais (itbāq) : son plein.", heavy: true },
  { id: 'sin', char: 'س', nameAr: 'سِين', name: 'sīn', makhraj: 14, how: "La pointe de la langue se place juste derrière les incisives du bas ; l'air siffle entre les incisives du haut et du bas, à peine écartées." },
  { id: 'zay', char: 'ز', nameAr: 'زَاي', name: 'zāy', makhraj: 14, how: "Même endroit que le sīn, la pointe derrière les incisives du bas, mais avec la voix : un sifflement qui vibre." },
  { id: 'sad', char: 'ص', nameAr: 'صَاد', name: 'ṣād', makhraj: 14, how: "La pointe derrière les incisives du bas, et le dos de la langue se relève vers le palais (itbāq) : un sifflement plein.", heavy: true },
  // 15–16 — les lèvres
  { id: 'fa', char: 'ف', nameAr: 'فَاء', name: 'fā’', makhraj: 15, how: "L'intérieur de la lèvre du bas touche le bout des incisives du haut ; l'air souffle entre les deux." },
  { id: 'ba', char: 'ب', nameAr: 'بَاء', name: 'bā’', makhraj: 16, how: "Les deux lèvres se ferment bien, puis s'ouvrent d'un coup (qalqala quand il est sākin).", qalqala: true },
  { id: 'mim', char: 'م', nameAr: 'مِيم', name: 'mīm', makhraj: 16, how: "Les deux lèvres se ferment doucement ; le son sort par le nez (ghunna).", ghunna: true },
  { id: 'waw', char: 'و', nameAr: 'وَاو', name: 'wāw', makhraj: 16, how: "Les lèvres s'arrondissent et s'avancent sans se fermer." },
  // 17 — le nez
  { id: 'ghunna', char: 'نّ مّ', nameAr: 'غُنَّة', name: 'ghunna', makhraj: 17, how: "Le son nasal du nūn et du mīm (avec shadda, en idghām ou en ikhfā’) sort par le nez : le voile du palais s'abaisse et laisse passer l'air.", ghunna: true },
]

export const letterById = (id: string): Letter | undefined => LETTERS.find((l) => l.id === id)
export const makhrajOf = (l: Letter): Makhraj => MAKHARIJ.find((m) => m.n === l.makhraj)!
export const regionOf = (l: Letter): Region => makhrajOf(l).region

/** Les lettres regroupées par zone, dans l'ordre des points de sortie. */
export function lettersByRegion(): { region: (typeof REGIONS)[number]; letters: Letter[] }[] {
  return REGIONS.map((region) => ({ region, letters: LETTERS.filter((l) => regionOf(l) === region.id) }))
}
