/**
 * Colores de categorías y economías.
 * Se guardan como #rrggbb (la base de datos solo comprueba ese formato), así que
 * cualquier color nuevo funciona sin tocar el esquema y los antiguos siguen igual.
 */

/** Paleta ordenada por gama (de rojos a violetas) y al final los neutros */
export const PALETTE = [
  '#be123c', '#ef4444', '#f43f5e', '#ec4899', '#d946ef',
  '#f97316', '#b45309', '#f59e0b', '#eab308', '#84cc16',
  '#22c55e', '#15803d', '#10b981', '#14b8a6', '#0f766e',
  '#06b6d4', '#0ea5e9', '#3b82f6', '#1e40af', '#6366f1',
  '#8b5cf6', '#a855f7', '#64748b', '#78716c',
]

/** Color de una categoría nueva creada al vuelo: va rotando por la paleta saltando de gama */
export const autoColor = (n: number) => PALETTE[(n * 7) % PALETTE.length]

const HEX = /^#[0-9a-fA-F]{6}$/

export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  if (!HEX.test(hex)) return { h: 230, s: 70, l: 50 }
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return { h: 0, s: 0, l: Math.round(l * 100) }
  const s = d / (1 - Math.abs(2 * l - 1))
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h = Math.round(h * 60)
  if (h < 0) h += 360
  return { h, s: Math.round(s * 100), l: Math.round(l * 100) }
}

export function hslToHex(h: number, s: number, l: number): string {
  const S = s / 100
  const L = l / 100
  const k = (n: number) => (n + h / 30) % 12
  const a = S * Math.min(L, 1 - L)
  const f = (n: number) => L - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))
  return '#' + [0, 8, 4].map((n) => Math.round(f(n) * 255).toString(16).padStart(2, '0')).join('')
}

/** Luminancia relativa (WCAG) de un #rrggbb */
export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Límites para que se vea bien en los dos modos: el texto blanco se lee encima (contraste ≥ 3 con blanco)
 *  y el punto de color no desaparece sobre el fondo oscuro (contraste ≥ 3 con slate-900). */
export const MIN_LUM = 0.13
export const MAX_LUM = 0.3

/**
 * Color hecho a mano a partir de una gama (0-359) y un tono (0 = claro, 100 = oscuro).
 * Ajusta la luz lo justo para quedar dentro de los límites de contraste.
 */
export function customColor(hue: number, tone: number): string {
  const h = ((Math.round(hue) % 360) + 360) % 360
  const s = 72
  let l = Math.round(62 - (Math.max(0, Math.min(100, tone)) / 100) * 34)
  let hex = hslToHex(h, s, l)
  while (luminance(hex) > MAX_LUM && l > 5) hex = hslToHex(h, s, --l)
  while (luminance(hex) < MIN_LUM && l < 95) hex = hslToHex(h, s, ++l)
  return hex
}

/** Al abrir el selector con un color guardado: en qué gama y tono está, para colocar los deslizadores */
export function toneOf(hex: string): { hue: number; tone: number } {
  const { h, l } = hexToHsl(hex)
  return { hue: h, tone: Math.round(Math.max(0, Math.min(100, ((62 - l) / 34) * 100))) }
}
