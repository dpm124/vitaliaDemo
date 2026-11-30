import { Link } from 'react-router-dom'
import { daysBetween, dateLabel } from '../calc'
import { useStore } from '../store'
import { tagColor, tagsByEvent } from '../tags'

/** Los próximos eventos con cuántos días faltan, en una tira que se desliza */
export function UpcomingEvents({ today }: { today: string }) {
  const { data } = useStore()
  const next = data.events
    .filter((e) => e.event_date && e.event_date >= today)
    .sort((a, b) => a.event_date!.localeCompare(b.event_date!))
    .slice(0, 8)
  if (!next.length) return null
  const tags = tagsByEvent(data.tags, data.event_tags)
  return (
    <section aria-label="Próximos eventos">
      <h2 className="mb-2 text-sm font-semibold muted">Próximos eventos</h2>
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
        {next.map((e) => {
          const d = daysBetween(today, e.event_date!)
          const crew = data.event_musicians.filter((l) => l.event_id === e.id).length
          const t = tags.get(e.id)?.[0]
          return (
            <Link key={e.id} to={`/eventos/evento/${e.id}`} className="card relative w-40 shrink-0 snap-start overflow-hidden">
              <span className={`absolute inset-y-0 left-0 w-1.5 ${t ? '' : 'bg-indigo-600'}`} style={t ? { background: tagColor(t.color) } : undefined} />
              <div className="text-3xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                {d === 0 ? 'Hoy' : d}
                {d > 0 && <span className="ml-1 text-sm font-medium muted">{d === 1 ? 'día' : 'días'}</span>}
              </div>
              <div className="mt-1 truncate text-sm font-semibold">{e.name}</div>
              {t && (
                <div className="truncate text-xs font-semibold" style={{ color: tagColor(t.color) }}>
                  {(tags.get(e.id) ?? []).map((x) => x.name).join(' · ')}
                </div>
              )}
              <div className="truncate text-xs muted">{dateLabel(e.event_date)}</div>
              <div className="truncate text-xs muted">{e.place || (crew ? `${crew} músicos` : ' ')}</div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
