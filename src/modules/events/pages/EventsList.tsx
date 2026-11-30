import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarDays, List, Plus, Tags } from 'lucide-react'
import { money, today as todayIso } from '../../../core/format'
import { Empty, Sheet } from '../../../core/ui'
import { byDate, checkEvent, dateLabel, eventMoney, paidByEvent, status } from '../calc'
import { useStore } from '../store'
import { ErrorBanner, PaidBar, StatusPill } from '../components/bits'
import { EventForm } from '../components/EventForm'
import { Avatar } from '../components/Avatar'
import { Calendar } from '../components/Calendar'
import { TagChip, TagManager } from '../components/Tags'
import { tagColor, tagsByEvent } from '../tags'

const VIEW_KEY = 'evt-list-view'
const readView = (): 'list' | 'calendar' => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'calendar' ? 'calendar' : 'list'
  } catch {
    return 'list'
  }
}

type Filter = 'next' | 'past' | 'all'
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'next', label: 'Próximos' },
  { id: 'past', label: 'Pasados' },
  { id: 'all', label: 'Todos' },
]

/** Todos los eventos, cada uno con su barra de pagado / pendiente */
export function EventsListPage() {
  const { data, error, clearError } = useStore()
  const nav = useNavigate()
  const [filter, setFilter] = useState<Filter>('next')
  const [adding, setAdding] = useState(false)
  const [view, setViewState] = useState(readView)
  const [tag, setTag] = useState<string | null>(null)
  const [managing, setManaging] = useState(false)
  const setView = (v: 'list' | 'calendar') => {
    setViewState(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {
      /* sin almacenamiento: no pasa nada */
    }
  }
  const tagMap = tagsByEvent(data.tags, data.event_tags)
  const tagsOf = (id: string) => tagMap.get(id) ?? []
  const today = todayIso()
  const paid = paidByEvent(data.payments)
  const byId = new Map(data.musicians.map((x) => [x.id, x]))
  const crewOf = (id: string) => data.event_musicians.filter((l) => l.event_id === id).flatMap((l) => byId.get(l.musician_id) ?? [])

  const isPast = (d: string | null) => !!d && d < today
  const tagged = tag && data.tags.some((t) => t.id === tag) ? data.events.filter((e) => tagsOf(e.id).some((t) => t.id === tag)) : data.events
  let list = [...tagged].sort(byDate)
  if (filter === 'next') list = list.filter((e) => !isPast(e.event_date))
  if (filter === 'past') list = list.filter((e) => isPast(e.event_date)).reverse()

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Eventos</h1>
        <button className="btn-primary" onClick={() => setAdding(true)}>
          <Plus size={18} /> Nuevo
        </button>
      </div>
      <ErrorBanner error={error} onClose={clearError} />

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {(
          [
            ['list', 'Lista', List],
            ['calendar', 'Calendario', CalendarDays],
          ] as const
        ).map(([v, label, Icon]) => (
          <button key={v} aria-pressed={view === v} className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium ${view === v ? 'bg-white shadow-xs dark:bg-slate-900' : 'muted'}`} onClick={() => setView(v)}>
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {data.tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
        {data.tags.map((t) => {
          const on = tag === t.id
          const c = tagColor(t.color)
          return (
            <button key={t.id} aria-pressed={on} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold" style={on ? { background: c, color: '#fff' } : { background: `${c}1f`, color: c }} onClick={() => setTag(on ? null : t.id)}>
              <span className="h-2 w-2 rounded-full" style={{ background: on ? '#fff' : c }} />
              {t.name}
              <span className={`text-xs font-medium ${on ? 'text-white/80' : 'opacity-70'}`}>{data.event_tags.filter((l) => l.tag_id === t.id).length}</span>
            </button>
          )
        })}
        <button className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-3 py-1.5 text-sm font-medium muted dark:border-slate-600" onClick={() => setManaging(true)}>
          <Tags size={14} /> Editar etiquetas
        </button>
        </div>
      )}
      {!data.tags.length && (
        <button className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-pink-300 bg-pink-50 p-3 text-left dark:border-pink-800 dark:bg-pink-950/30" onClick={() => setManaging(true)}>
          <Tags size={22} className="shrink-0 text-pink-600" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">Crea etiquetas de colores</span>
            <span className="block text-xs muted">Boda, comunión, cóctel… Así ves de un vistazo qué es cada evento y puedes filtrarlos.</span>
          </span>
          <Plus size={18} className="shrink-0 text-pink-600" />
        </button>
      )}

      {view === 'calendar' ? (
        <Calendar events={tagged} tagsOf={tagsOf} today={today} />
      ) : (
        <>
      <div className="flex gap-2">
        {FILTERS.map((f) => (
          <button key={f.id} className={`chip ${filter === f.id ? 'bg-indigo-600 text-white' : 'bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700'}`} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>

      {!list.length && <Empty>{data.events.length ? 'No hay eventos aquí.' : 'Aún no tienes eventos.'}</Empty>}
      <div className="space-y-3">
        {list.map((e) => {
          const m = eventMoney(e, paid.get(e.id) ?? 0)
          return (
            <Link key={e.id} to={`/eventos/evento/${e.id}`} className="card relative block space-y-2 overflow-hidden" style={tagsOf(e.id)[0] ? { background: `linear-gradient(90deg, ${tagColor(tagsOf(e.id)[0].color)}14, transparent 60%)` } : undefined}>
              {tagsOf(e.id).length > 0 && (
                <span className="absolute inset-y-0 left-0 flex w-1.5 flex-col">
                  {tagsOf(e.id).map((t) => (
                    <span key={t.id} className="flex-1" style={{ background: tagColor(t.color) }} />
                  ))}
                </span>
              )}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{e.name}</div>
                  <div className="truncate text-xs muted">
                    {dateLabel(e.event_date)}
                    {e.place && ` · ${e.place}`}
                  </div>
                  {tagsOf(e.id).length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {tagsOf(e.id).map((t) => (
                        <TagChip key={t.id} tag={t} small />
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <StatusPill s={status(e, m, today)} />
                  {checkEvent(e, data.payments, data.event_musicians, data.expenses).length > 0 && (
                    <span className="chip bg-amber-100 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">⚠ No cuadra</span>
                  )}
                </div>
              </div>
              <PaidBar m={m} />
              <div className="flex justify-between text-sm tabular-nums">
                <span>
                  <b>{money(m.paid)}</b> <span className="muted">de {money(m.expected)}</span>
                </span>
                {m.pending > 0 && <span className="muted">faltan {money(m.pending)}</span>}
              </div>
              {crewOf(e.id).length > 0 && (
                <div className="flex items-center -space-x-2 pt-0.5">
                  {crewOf(e.id).slice(0, 6).map((x) => (
                    <Avatar key={x.id} code={x.avatar} name={x.name} size={28} className="ring-2 ring-white dark:ring-slate-900" />
                  ))}
                  {crewOf(e.id).length > 6 && <span className="pl-3 text-xs muted">+{crewOf(e.id).length - 6}</span>}
                </div>
              )}
            </Link>
          )
        })}
      </div>
        </>
      )}

      <Sheet open={managing} onClose={() => setManaging(false)} title="Etiquetas">
        {managing && <TagManager />}
      </Sheet>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Nuevo evento">
        {adding && (
          <EventForm
            onDone={(id) => {
              setAdding(false)
              if (id) nav(`/eventos/evento/${id}`)
            }}
          />
        )}
      </Sheet>
    </div>
  )
}
