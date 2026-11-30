import type { EventSong, EventTag, Moment, Tag } from './types'

/** Colores de las etiquetas: el nombre se guarda en la base de datos y aquí está cómo se pinta */
export const TAG_COLORS: Record<string, { dot: string; label: string }> = {
  rose: { dot: '#e11d48', label: 'Rosa' },
  violet: { dot: '#7c3aed', label: 'Morado' },
  emerald: { dot: '#059669', label: 'Verde' },
  amber: { dot: '#d97706', label: 'Ámbar' },
  sky: { dot: '#0284c7', label: 'Azul' },
  orange: { dot: '#ea580c', label: 'Naranja' },
  teal: { dot: '#0d9488', label: 'Turquesa' },
  wine: { dot: '#9f1239', label: 'Vino' },
  slate: { dot: '#475569', label: 'Gris' },
}
export const COLOR_KEYS = Object.keys(TAG_COLORS)
export const tagColor = (c: string) => (TAG_COLORS[c] ?? TAG_COLORS.rose).dot

/** Las que se proponen mientras aún no tienes ninguna */
export const DEFAULT_TAGS: { name: string; color: string }[] = [
  { name: 'Boda', color: 'rose' },
  { name: 'Ceremonia civil', color: 'violet' },
  { name: 'Ceremonia religiosa', color: 'sky' },
  { name: 'Cóctel', color: 'amber' },
  { name: 'Comunión', color: 'teal' },
]

/** Etiquetas de cada evento (id del evento → etiquetas, por nombre) */
export function tagsByEvent(tags: Tag[], links: EventTag[]) {
  const byId = new Map(tags.map((t) => [t.id, t]))
  const out = new Map<string, Tag[]>()
  for (const l of links) {
    const t = byId.get(l.tag_id)
    if (!t) continue
    out.set(l.event_id, [...(out.get(l.event_id) ?? []), t].sort((a, b) => a.name.localeCompare(b.name)))
  }
  return out
}

/** Qué hay que añadir y quitar para que un evento tenga justo estas etiquetas */
export function tagDiff(current: EventTag[], wanted: string[]) {
  const has = new Set(current.map((l) => l.tag_id))
  const want = new Set(wanted)
  return { add: wanted.filter((id) => !has.has(id)), remove: current.filter((l) => !want.has(l.tag_id)).map((l) => l.id) }
}

export const MOMENTS: { id: Moment; label: string }[] = [
  { id: 'entrada', label: 'Entrada' },
  { id: 'ceremonia', label: 'Ceremonia' },
  { id: 'salida', label: 'Salida' },
  { id: 'coctel', label: 'Cóctel' },
  { id: 'banquete', label: 'Banquete' },
  { id: 'baile', label: 'Baile' },
  { id: 'otro', label: 'Otro' },
]
export const MOMENT_LABEL = Object.fromEntries(MOMENTS.map((m) => [m.id, m.label])) as Record<Moment, string>

/** Repertorio de un evento agrupado por momento, en el orden de la boda */
export function setlist(links: EventSong[], eventId: string) {
  const mine = links.filter((l) => l.event_id === eventId)
  return MOMENTS.map((m) => ({ moment: m.id, items: mine.filter((l) => l.moment === m.id).sort((a, b) => a.position - b.position) })).filter((g) => g.items.length)
}

/** Siguiente posición libre al final de un momento */
export const nextPosition = (items: EventSong[]) => items.reduce((n, l) => Math.max(n, l.position + 1), 0)

/** Cambios de posición para subir (-1) o bajar (+1) una canción dentro de su momento */
export function moveSong(items: EventSong[], id: string, dir: -1 | 1): { id: string; position: number }[] {
  const list = [...items].sort((a, b) => a.position - b.position)
  const i = list.findIndex((l) => l.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= list.length) return []
  ;[list[i], list[j]] = [list[j], list[i]]
  return list.map((l, k) => ({ id: l.id, position: k })).filter((c) => items.find((l) => l.id === c.id)!.position !== c.position)
}

const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`

/** Días de un mes en semanas que empiezan en lunes; null = hueco antes del día 1 o después del último */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const first = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const cells: (string | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => iso(year, month, i + 1))]
  while (cells.length % 7) cells.push(null)
  const weeks: (string | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
