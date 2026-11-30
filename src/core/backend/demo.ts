/**
 * Datos de la demo pública (DEMO=1). Son inventados y vienen de demo/seed.json.
 *
 * - Se guardan solo en memoria: nada va a localStorage ni a ningún servidor. Al recargar la página vuelven los de partida.
 * - El archivo tiene una fecha de referencia (anchor). Al cargar, todas las fechas se mueven los mismos días
 *   para que «hoy» de la demo sea hoy de verdad (entrenos de esta semana, entregas de la próxima…).
 */

export interface DemoSeed {
  /** Fecha (YYYY-MM-DD) que hace de «hoy» dentro del archivo */
  anchor: string
  /** Claves de almacenamiento sin el prefijo "econom:" (p. ej. "econ_transactions") y su contenido */
  tables: Record<string, unknown>
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})(.*)$/
const MONTH = /^(\d{4})-(\d{2})$/

const utc = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d)
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)

/** Días enteros entre dos fechas YYYY-MM-DD */
export function daysBetween(from: string, to: string): number {
  const [a, b] = [DAY.exec(from), DAY.exec(to)]
  if (!a || !b) return 0
  return Math.round((utc(+b[1], +b[2], +b[3]) - utc(+a[1], +a[2], +a[3])) / 86_400_000)
}

/** Mueve una fecha (YYYY-MM-DD…) o un mes (YYYY-MM). Cualquier otro texto se deja igual. */
export function shiftValue(v: string, days: number, months: number): string {
  const d = DAY.exec(v)
  if (d) return iso(utc(+d[1], +d[2], +d[3]) + days * 86_400_000) + d[4]
  const m = MONTH.exec(v)
  if (m) {
    const t = +m[1] * 12 + (+m[2] - 1) + months
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
  }
  return v
}

function shiftDeep(v: unknown, days: number, months: number): unknown {
  if (typeof v === 'string') return shiftValue(v, days, months)
  if (Array.isArray(v)) return v.map((x) => shiftDeep(x, days, months))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shiftDeep(x, days, months)]))
  return v
}

/** Contenido inicial de la demo con las fechas movidas a «hoy». Si el archivo no es válido, la demo empieza vacía. */
export function loadSeed(seed: unknown, today: string): Map<string, string> {
  const out = new Map<string, string>()
  if (!seed || typeof seed !== 'object') return out
  const { anchor, tables } = seed as Partial<DemoSeed>
  if (typeof anchor !== 'string' || !DAY.test(anchor) || !tables || typeof tables !== 'object') return out
  const days = daysBetween(anchor, today)
  const months = monthsBetween(anchor, shiftValue(anchor, days, 0))
  for (const [k, v] of Object.entries(tables)) out.set(k, JSON.stringify(shiftDeep(v, days, months)))
  return out
}

function monthsBetween(from: string, to: string): number {
  const [a, b] = [DAY.exec(from)!, DAY.exec(to)!]
  return (+b[1] - +a[1]) * 12 + (+b[2] - +a[2])
}

/** Hoy en la hora del navegador (YYYY-MM-DD) */
export function localToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
