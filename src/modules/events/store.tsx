import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { db } from './db'
import type { DocItem, EventItem, EventMusician, EventSong, EventTag, Expense, Musician, Payment, Profile, Recurring, Song, SongFolder, Tag } from './types'

export interface Data {
  events: EventItem[]
  payments: Payment[]
  musicians: Musician[]
  event_musicians: EventMusician[]
  expenses: Expense[]
  recurring: Recurring[]
  documents: DocItem[]
  /** datos de quien firma los documentos (null si aún no los has puesto) */
  profile: Profile | null
  tags: Tag[]
  event_tags: EventTag[]
  songs: Song[]
  /** ordenadas por momento y posición */
  event_songs: EventSong[]
  song_folders: SongFolder[]
}

// numeric llega como texto desde Postgres: lo pasamos a número una vez aquí
const num = <T extends object>(rows: T[], keys: (keyof T)[]) => rows.map((r) => ({ ...r, ...Object.fromEntries(keys.map((k) => [k, Number(r[k])])) }))

export async function loadAll(): Promise<Data> {
  const [events, payments, musicians, links, expenses, recurring] = await Promise.all([db.list('events'), db.list('payments'), db.list('musicians'), db.list('event_musicians'), db.list('expenses'), db.list('recurring').catch(() => [] as Recurring[])])
  // tablas de documentos: si aún no existen, la app funciona igual
  const [documents, profiles] = await Promise.all([db.list('documents').catch(() => [] as DocItem[]), db.list('profile').catch(() => [] as Profile[])])
  // etiquetas y repertorio: si aún no existen las tablas, la app funciona igual
  const [tags, eventTags, songs, eventSongs] = await Promise.all([db.list('tags').catch(() => [] as Tag[]), db.list('event_tags').catch(() => [] as EventTag[]), db.list('songs').catch(() => [] as Song[]), db.list('event_songs').catch(() => [] as EventSong[])])
  const folders = await db.list('song_folders').catch(() => [] as SongFolder[])
  // filas creadas antes de añadir lugar, teléfono y requisitos (modo local)
  const full = events.map((e) => ({ ...e, place: e.place ?? '', phone: e.phone ?? '', requirements: e.requirements ?? '', econ_tx_id: e.econ_tx_id ?? null, econ_amount: e.econ_amount == null ? null : Number(e.econ_amount) }))
  // (modo local) filas anteriores a los pagos previstos y al reparto
  const pays = payments.map((p) => ({ ...p, received: p.received ?? true }))
  const event_musicians = links.map((l) => ({ ...l, fee: l.fee ?? 0, paid_out: l.paid_out ?? false }))
  return {
    events: num(full, ['total']),
    payments: num(pays, ['amount']),
    musicians: musicians.map((m) => ({ ...m, note: m.note ?? '', avatar: m.avatar ?? '' })).sort((a, b) => a.name.localeCompare(b.name)),
    event_musicians: num(event_musicians, ['fee']),
    expenses: num(
      expenses.map((x) => ({ ...x, econ_tx_id: x.econ_tx_id ?? null, recurring_id: x.recurring_id ?? null })),
      ['amount'],
    ),
    recurring: num(recurring, ['amount', 'months', 'day']),
    documents: documents.map((d) => ({ ...d, updated_at: d.updated_at ?? '' })).sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    profile: profiles[0] ?? null,
    tags: [...tags].sort((a, b) => a.name.localeCompare(b.name)),
    event_tags: eventTags,
    songs: songs.map((x) => ({ ...x, author: x.author ?? '', note: x.note ?? '', moment: x.moment ?? '', folder_id: x.folder_id ?? null })).sort((a, b) => a.title.localeCompare(b.title)),
    event_songs: num(eventSongs, ['position']).sort((a, b) => a.position - b.position),
    song_folders: [...folders].sort((a, b) => a.name.localeCompare(b.name)),
  }
}

interface Store {
  data: Data
  error: string | null
  clearError: () => void
  /** Ejecuta una operación y recarga los datos */
  run: (fn: () => Promise<unknown>) => Promise<boolean>
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>({ events: [], payments: [], musicians: [], event_musicians: [], expenses: [], recurring: [], documents: [], profile: null, tags: [], event_tags: [], songs: [], event_songs: [], song_folders: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const inflight = useRef<Promise<void> | null>(null)
  const reload = useCallback(() => {
    if (inflight.current) return inflight.current
    inflight.current = (async () => {
      try {
        setData(await loadAll())
        setError(null)
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setLoading(false)
        inflight.current = null
      }
    })()
    return inflight.current
  }, [])

  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      let ok = true
      try {
        await fn()
      } catch (e) {
        ok = false
        setError((e as Error).message)
      }
      await reload()
      return ok
    },
    [reload],
  )

  useEffect(() => {
    reload()
  }, [reload])

  if (loading) return <div className="flex min-h-screen items-center justify-center muted">Cargando…</div>
  return <Ctx.Provider value={{ data, error, clearError: () => setError(null), run }}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider missing')
  return s
}
