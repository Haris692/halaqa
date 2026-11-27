/**
 * Les trois temps de chaque lettre, en phrases courtes pour l'animation :
 * 1. le geste (ce qui bouge), 2. le point (où ça touche ou s'approche), 3. l'air (ou le son).
 * Tirés des explications de letters.ts ; à faire relire par l'enseignante.
 */
export const BEATS: Readonly<Record<string, readonly [string, string, string]>> = {
  alif: ['La bouche s’ouvre, la langue reste posée au fond.', 'Rien ne se touche : tout le vide de la bouche et de la gorge résonne.', 'La voix s’allonge après une fatḥa.'],
  'waw-madd': ['Les lèvres s’arrondissent et s’avancent.', 'Elles ne se touchent pas : l’air passe librement.', 'La voix s’allonge après une ḍamma.'],
  'ya-madd': ['Le milieu de la langue monte vers le palais.', 'Il ne le touche pas : le passage reste ouvert.', 'La voix s’allonge après une kasra.'],
  hamza: ['Tout au fond de la gorge, la glotte se ferme.', 'L’air est bloqué un court instant…', '… puis la glotte s’ouvre d’un coup.'],
  ha2: ['Tout au fond de la gorge, là où naît la hamza.', 'La glotte reste ouverte : rien ne se ferme.', 'Un souffle léger et chaud sort.'],
  ayn: ['La racine de la langue recule vers la paroi de la gorge.', 'Le milieu de la gorge se resserre, sans se fermer.', 'La voix passe en vibrant.'],
  ha: ['La racine de la langue recule, comme pour le ʿayn.', 'Le milieu de la gorge se resserre.', 'Un souffle serré sort, sans voix et sans raclement.'],
  ghayn: ['Le fond de la langue monte vers la luette.', 'Il laisse un passage étroit en haut de la gorge.', 'L’air frotte, avec la voix : son plein.'],
  kha: ['Le fond de la langue monte vers la luette.', 'Il laisse un passage étroit, comme pour le ghayn.', 'L’air frotte, sans voix : son plein.'],
  qaf: ['Le fond de la langue monte…', '… et se colle au voile du palais, juste avant la luette.', 'Il se détache : l’air sort d’un coup.'],
  kaf: ['Le fond de la langue monte, un peu plus en avant que pour le qāf.', 'Il touche le palais là où il devient dur.', 'Il se détache et laisse sortir un souffle.'],
  jim: ['Le milieu de la langue monte.', 'Il se colle au milieu du palais.', 'Il se détache d’un coup.'],
  shin: ['Le milieu de la langue monte vers le palais.', 'Il s’en approche sans le toucher.', 'L’air se répand dans toute la bouche (tafashshī).'],
  ya: ['Le milieu de la langue monte vers le palais.', 'Il laisse un passage plus large que pour le shīn.', 'La voix passe, sans frottement.'],
  dad: ['Le bord de la langue s’élargit vers les molaires du haut.', 'Il s’appuie contre elles ; le dos de la langue se relève.', 'L’air passe sur le côté : son plein.'],
  lam: ['La pointe et les bords avant de la langue montent.', 'Ils touchent la gencive du haut, d’une prémolaire à l’autre.', 'L’air passe sur les côtés de la langue.'],
  nun: ['La pointe de la langue monte.', 'Elle touche la gencive des incisives du haut.', 'Le voile du palais s’abaisse : le son passe par le nez.'],
  ra: ['La pointe de la langue monte, un peu recourbée.', 'Elle touche la gencive, un peu en arrière du nūn.', 'Une seule vibration légère, sans rouler.'],
  ta: ['La pointe de la langue monte.', 'Elle se colle à la racine des incisives du haut.', 'Elle se détache avec un souffle.'],
  dal: ['La pointe de la langue monte.', 'Elle se colle à la racine des incisives du haut.', 'Elle se détache avec la voix, sans souffle.'],
  tta: ['La pointe monte et tout le dos de la langue se relève.', 'La pointe se colle à la racine des incisives du haut.', 'Elle se détache : son plein.'],
  tha: ['La pointe de la langue avance entre les dents.', 'Elle touche le bout des incisives du haut.', 'L’air souffle entre la langue et les dents, sans voix.'],
  dhal: ['La pointe de la langue avance entre les dents.', 'Elle touche le bout des incisives du haut.', 'L’air passe avec la voix.'],
  zza: ['La pointe avance et le dos de la langue se relève.', 'La pointe touche le bout des incisives du haut.', 'L’air passe avec la voix : son plein.'],
  sin: ['La pointe de la langue descend derrière les incisives du bas.', 'Les dents du haut et du bas sont presque fermées.', 'L’air siffle entre les incisives, sans voix.'],
  zay: ['La pointe de la langue descend derrière les incisives du bas.', 'Les dents du haut et du bas sont presque fermées.', 'L’air siffle avec la voix : un sifflement qui vibre.'],
  sad: ['La pointe descend derrière les incisives du bas, le dos se relève.', 'Les dents du haut et du bas sont presque fermées.', 'Un sifflement plein.'],
  fa: ['La lèvre du bas remonte.', 'Son intérieur touche le bout des incisives du haut.', 'L’air souffle entre la lèvre et les dents.'],
  ba: ['Les deux lèvres se rapprochent.', 'Elles se ferment bien : l’air est bloqué.', 'Elles s’ouvrent d’un coup.'],
  mim: ['Les deux lèvres se rapprochent.', 'Elles se ferment doucement.', 'Le son sort par le nez (ghunna).'],
  waw: ['Les lèvres s’arrondissent et s’avancent.', 'Elles ne se ferment pas.', 'La voix passe entre les lèvres arrondies.'],
  ghunna: ['Le voile du palais s’abaisse.', 'Le passage vers le nez s’ouvre.', 'Le son du nūn et du mīm résonne dans le nez.'],
}

/** titre court de chaque temps */
export const BEAT_TITLES = ['Le geste', 'Le point', 'L’air'] as const
