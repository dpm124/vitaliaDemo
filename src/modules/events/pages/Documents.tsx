import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FileCheck2, FileClock, Pencil, Plus, UserRound } from 'lucide-react'
import { Empty, Sheet } from '../../../core/ui'
import { today as todayIso } from '../../../core/format'
import { euros, KIND_LABEL, shortDate } from '../docs'
import { useStore } from '../store'
import type { DocKind } from '../types'
import { ErrorBanner } from '../components/bits'
import { ProfileForm } from '../components/ProfileForm'
import { useCreateDoc } from '../useCreateDoc'

type Filter = 'all' | DocKind
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'receipt', label: 'Justificantes' },
  { id: 'deposit', label: 'Señales' },
]

/** Todos los documentos (justificantes y peticiones de señal), para encontrarlos, editarlos o descargarlos */
export function DocumentsPage() {
  const { data, error, clearError } = useStore()
  const create = useCreateDoc()
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [profile, setProfile] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const needle = q.trim().toLowerCase()
  const eventName = new Map(data.events.map((e) => [e.id, e.name]))
  const list = data.documents.filter((d) => (filter === 'all' || d.kind === filter) && (!needle || `${d.title} ${d.number} ${d.data.client} ${d.data.place} ${eventName.get(d.event_id ?? '') ?? ''}`.toLowerCase().includes(needle)))
  const p = data.profile

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Documentos</h1>
        <button className="btn-primary" onClick={() => setChoosing(true)}>
          <Plus size={18} /> Nuevo
        </button>
      </div>
      <ErrorBanner error={error} onClose={clearError} />

      <button className="card flex w-full items-center gap-3 text-left" onClick={() => setProfile(true)}>
        {p?.logo ? <img src={p.logo} alt="" className="h-12 w-12 rounded-xl bg-white object-contain" /> : <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-pink-50 text-indigo-600 dark:bg-pink-950/40"><UserRound /></span>}
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-medium muted">Tus datos (salen en todos los documentos)</span>
          <span className="block truncate font-semibold">{p?.issuer_name || 'Pon tu nombre, DNI, logo y firma'}</span>
          {p && <span className="block truncate text-xs muted">{[p.issuer_id, p.city, p.signature ? 'con firma' : 'sin firma'].filter(Boolean).join(' · ')}</span>}
        </span>
        <Pencil size={16} className="shrink-0 muted" />
      </button>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f.id} className={`chip ${filter === f.id ? 'bg-indigo-600 text-white' : 'bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700'}`} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      {data.documents.length > 5 && <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por cliente, lugar o número" aria-label="Buscar documento" />}

      {!list.length && <Empty>{data.documents.length ? 'No hay documentos aquí.' : 'Aún no tienes documentos. Crea uno con «Nuevo» o desde la ficha de un evento.'}</Empty>}
      <div className="space-y-2">
        {list.map((d) => {
          const Icon = d.kind === 'receipt' ? FileCheck2 : FileClock
          return (
            <Link key={d.id} to={`/eventos/documento/${d.id}`} className="card flex items-center gap-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${d.kind === 'receipt' ? 'bg-pink-100 text-indigo-700 dark:bg-pink-950/50 dark:text-indigo-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'}`}>
                <Icon size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{d.data.client || 'Sin nombre'}</span>
                <span className="block truncate text-xs muted">
                  {KIND_LABEL[d.kind]} · Nº {d.number} · {shortDate(d.data.issuedOn)}
                  {d.event_id && eventName.get(d.event_id) ? ` · ${eventName.get(d.event_id)}` : ''}
                </span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums">{euros(d.data.amount)}</span>
            </Link>
          )
        })}
      </div>

      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Nuevo documento">
        {choosing && <NewDocChooser onPick={(k, eventId) => create(k, eventId)} />}
      </Sheet>
      <Sheet open={profile} onClose={() => setProfile(false)} title="Tus datos">
        {profile && <ProfileForm onDone={() => setProfile(false)} />}
      </Sheet>
    </div>
  )
}

/** Elegir tipo y (si quieres) el evento del que sacar los datos */
function NewDocChooser({ onPick }: { onPick: (k: DocKind, eventId?: string) => void }) {
  const { data } = useStore()
  const [kind, setKind] = useState<DocKind>('receipt')
  const today = todayIso()
  const events = [...data.events].sort((a, b) => Math.abs(Date.parse(a.event_date ?? '2100-01-01') - Date.parse(today)) - Math.abs(Date.parse(b.event_date ?? '2100-01-01') - Date.parse(today)))
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {(['receipt', 'deposit'] as const).map((k) => (
          <button key={k} className={`rounded-lg py-2 text-sm font-medium ${kind === k ? 'bg-white shadow-xs dark:bg-slate-900' : 'muted'}`} onClick={() => setKind(k)}>
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <p className="text-sm muted">Elige el evento y se rellena solo, o empieza en blanco.</p>
      <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
        {events.map((e) => (
          <button key={e.id} className="flex w-full items-center justify-between gap-2 py-2.5 text-left" onClick={() => onPick(kind, e.id)}>
            <span className="min-w-0 truncate font-medium">{e.name}</span>
            <span className="shrink-0 text-xs muted">{e.event_date ? shortDate(e.event_date) : 'sin fecha'}</span>
          </button>
        ))}
      </div>
      <button className="btn-ghost w-full" onClick={() => onPick(kind)}>
        Empezar en blanco
      </button>
    </div>
  )
}
