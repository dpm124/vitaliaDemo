import { useState } from 'react'
import { MapPin, Phone, Plus } from 'lucide-react'
import { Empty, Sheet } from '../../../core/ui'
import { useStore } from '../store'
import type { Musician } from '../types'
import { ErrorBanner } from '../components/bits'
import { MusicianForm } from '../components/MusicianForm'
import { Avatar } from '../components/Avatar'

/** Los músicos con los que trabajas: instrumentos, de dónde vienen y en cuántos eventos están */
export function MusiciansPage() {
  const { data, error, clearError } = useStore()
  const [editing, setEditing] = useState<Musician | 'new' | null>(null)
  const [q, setQ] = useState('')

  const count = new Map<string, number>()
  for (const em of data.event_musicians) count.set(em.musician_id, (count.get(em.musician_id) ?? 0) + 1)
  const needle = q.trim().toLowerCase()
  const list = data.musicians.filter((m) => !needle || `${m.name} ${m.instruments} ${m.origin} ${m.note}`.toLowerCase().includes(needle))

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Músicos</h1>
        <button className="btn-primary" onClick={() => setEditing('new')}>
          <Plus size={18} /> Nuevo músico
        </button>
      </div>
      <ErrorBanner error={error} onClose={clearError} />

      {data.musicians.length > 5 && <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, instrumento o lugar" aria-label="Buscar músico" />}

      {!data.musicians.length && <Empty>Aún no tienes músicos. Añádelos con su instrumento y de dónde vienen, y luego asígnalos a cada evento.</Empty>}
      <div className="grid gap-3 sm:grid-cols-2">
        {list.map((m) => {
          const n = count.get(m.id) ?? 0
          return (
            <button key={m.id} className="card block text-left" onClick={() => setEditing(m)}>
              <div className="flex items-center gap-3">
                <Avatar code={m.avatar} name={m.name} instruments={m.instruments} size={48} />
                <div className="min-w-0 flex-1 truncate font-semibold">{m.name}</div>
                <span className="shrink-0 text-xs muted">
                  {n} {n === 1 ? 'evento' : 'eventos'}
                </span>
              </div>
              {m.instruments && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {m.instruments.split(',').map((i) => (
                    <span key={i} className="chip bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                      {i.trim()}
                    </span>
                  ))}
                </div>
              )}
              {m.note && <p className="mt-1.5 line-clamp-2 text-sm muted">{m.note}</p>}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm muted">
                {m.origin && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={14} /> {m.origin}
                  </span>
                )}
                {m.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone size={14} /> {m.phone}
                  </span>
                )}
              </div>
            </button>
          )
        })}
      </div>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Nuevo músico' : 'Músico'}>
        {editing !== null && <MusicianForm key={editing === 'new' ? 'new' : editing.id} musician={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}
