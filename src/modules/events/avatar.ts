/**
 * Avatares de músicos dibujados por código (SVG). Se guardan como un texto corto con
 * el número de cada opción, por ejemplo "2-1-3-0-1-4-2". Si un músico no tiene avatar
 * guardado, se genera uno a partir de su nombre, así nadie se queda sin cara.
 */

export const SKIN = ['#fde2cf', '#f5c9a6', '#e0a878', '#b97a4f', '#8a5634', '#5c3a22']
export const HAIR_COLOR = ['#2b1d16', '#5a3825', '#a0662f', '#e6c06b', '#c2452d', '#9ca3af', '#f472b6', '#7c3aed']
export const BG = ['#fbcfe8', '#f9a8d4', '#fecdd3', '#fde68a', '#bbf7d0', '#bae6fd', '#ddd6fe', '#e7e5e4']
export const SHIRT = ['#9f1239', '#be185d', '#1e293b', '#0f766e', '#1d4ed8', '#f59e0b']

export const HAIR = ['Rapado', 'Corto', 'Largo', 'Rizos', 'Moño', 'Cresta', 'Flequillo'] as const
export const EXTRA = ['Nada', 'Gafas', 'Gafas de sol', 'Sombrero', 'Lazo', 'Cascos', 'Barba', 'Bigote'] as const
export const FACE = ['Sonrisa', 'Risa', 'Guiño', 'Tranquilo'] as const
/** 0 = el de sus instrumentos (se adivina del texto), 1 = ninguno */
export const INSTRUMENT = ['Según sus instrumentos', 'Ninguno', 'Violín', 'Violonchelo', 'Guitarra', 'Piano', 'Voz', 'Saxofón', 'Trompeta', 'Batería', 'Flauta'] as const

export type AvatarOpts = { skin: number; hair: number; hairColor: number; extra: number; face: number; bg: number; shirt: number; instrument: number }
export const KEYS: (keyof AvatarOpts)[] = ['skin', 'hair', 'hairColor', 'extra', 'face', 'bg', 'shirt', 'instrument']
export const SIZES: Record<keyof AvatarOpts, number> = {
  skin: SKIN.length,
  hair: HAIR.length,
  hairColor: HAIR_COLOR.length,
  extra: EXTRA.length,
  face: FACE.length,
  bg: BG.length,
  shirt: SHIRT.length,
  instrument: INSTRUMENT.length,
}

/** Número estable a partir de un texto (FNV-1a) */
function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Avatar por defecto: siempre el mismo para el mismo nombre */
export function fromName(name: string): AvatarOpts {
  const n = name.trim().toLowerCase() || '?'
  let h = hash(n)
  const o = {} as AvatarOpts
  for (const k of KEYS) {
    o[k] = h % SIZES[k]
    h = (Math.floor(h / SIZES[k]) ^ hash(k + n)) >>> 0
  }
  // por defecto, sin accesorios raros: solo nada, gafas o barba
  o.extra = [0, 1, 6][o.extra % 3]
  o.instrument = 0
  return o
}

export function randomAvatar(rand: () => number = Math.random): AvatarOpts {
  const o = {} as AvatarOpts
  for (const k of KEYS) o[k] = Math.floor(rand() * SIZES[k])
  return o
}

export function encode(o: AvatarOpts): string {
  return KEYS.map((k) => o[k]).join('-')
}

/** Lee el texto guardado; si está vacío o mal, usa el del nombre */
export function decode(code: string | null | undefined, name: string): AvatarOpts {
  const base = fromName(name)
  if (!code || !/^\d{1,2}(-\d{1,2}){0,9}$/.test(code)) return base
  const parts = code.split('-').map(Number)
  KEYS.forEach((k, i) => {
    const v = parts[i]
    if (Number.isInteger(v) && v >= 0 && v < SIZES[k]) base[k] = v
  })
  return base
}

const GUESS: [RegExp, number][] = [
  [/violonchelo|chelo|cello/i, 3],
  [/viol[ií]n|viola/i, 2],
  [/guitarra|bajo|ukelele/i, 4],
  [/piano|teclado|[óo]rgano/i, 5],
  [/voz|cant|soprano|tenor|coro/i, 6],
  [/saxo/i, 7],
  [/trompeta|tromb[óo]n|fliscorno/i, 8],
  [/bater[ií]a|percusi[óo]n|caj[óo]n|tambor/i, 9],
  [/flauta|clarinete|oboe/i, 10],
]

/** Qué instrumento dibujar: el elegido, o el primero que reconozcamos en sus instrumentos */
export function instrumentToDraw(o: AvatarOpts, instruments = ''): number {
  if (o.instrument !== 0) return o.instrument
  const first = instruments.split(',')[0] ?? ''
  for (const [re, i] of GUESS) if (re.test(first)) return i
  for (const [re, i] of GUESS) if (re.test(instruments)) return i
  return 1
}
