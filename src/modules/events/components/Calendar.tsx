import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { MONTHS, monthGrid, tagColor } from '../tags'
import type { EventItem, Tag } from '../types'
import { TagChip } from './Tags'

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const NO_TAG = '#db2777'

/** Calendario del mes con un punto por evento (del color de su etiqueta) y, debajo, los eventos de cada semana */
export function Calendar({ events, tagsOf, today }: { events: EventItem[]; tagsOf: (id: string) => Tag[]; today: string }) {
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }))
  const [picked, setPicked] = useState<string | null>(null)
  const weeks = monthGrid(ym.y, ym.m)
  const byDay = new Map<string, EventItem[]>()
  for (const e of events) if (e.event_date) byDay.set(e.event_date, [...(byDay.get(e.event_date) ?? []), e])
  const shift = (d: number) => {
    setPicked(null)
    setYm(({ y, m }) => ({ y: y + Math.floor((m + d) / 12), m: (((m + d) % 12) + 12) % 12 }))
  }
  const dot = (e: EventItem) => {
    const t = tagsOf(e.id)[0]
    return t ? tagColor(t.color) : NO_TAG
  }
  const undated = events.filter((e) => !e.event_date)
  const groups = weeks
    .map((w) => {
      const days = w.filter((d): d is string => !!d)
      return { from: days[0], to: days[days.length - 1], items: days.flatMap((d) => byDay.get(d) ?? []) }
    })
    .filter((g) => g.items.length && (!picked || (picked >= g.from && picked <= g.to)))
    .map((g) => ({ ...g, items: picked ? g.items.filter((e) => e.event_date === picked) : g.items }))

  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <button className="rounded-xl p-2 muted hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => shift(-1)} aria-label="Mes anterior">
            <ChevronLeft size={20} />
          </button>
          <button className="font-display text-lg font-semibold capitalize" onClick={() => { setPicked(null); setYm({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }) }}>
            {MONTHS[ym.m]} {ym.y}
          </button>
          <button className="rounded-xl p-2 muted hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => shift(1)} aria-label="Mes siguiente">
            <ChevronRight size={20} />
          </button>
        </div>
        <div className="grid grid-cols-7 text-center text-xs font-medium muted">
          {WEEKDAYS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {weeks.flat().map((d, i) => {
            if (!d) return <span key={i} />
            const items = byDay.get(d) ?? []
            const isToday = d === today
            const isPicked = d === picked
            return (
              <button
                key={d}
                disabled={!items.length}
                aria-label={`${Number(d.slice(8))} de ${MONTHS[ym.m]}${items.length ? `: ${items.map((e) => e.name).join(', ')}` : ''}`}
                className={`flex aspect-square flex-col items-center justify-center gap-0.5 rounded-xl text-sm tabular-nums ${isPicked ? 'bg-indigo-600 text-white' : items.length ? 'bg-pink-50 font-semibold dark:bg-pink-950/40' : 'muted'} ${isToday && !isPicked ? 'ring-2 ring-indigo-400' : ''}`}
                onClick={() => setPicked(isPicked ? null : d)}
              >
                {Number(d.slice(8))}
                {items.length > 0 && (
                  <span className="flex gap-0.5">
                    {items.slice(0, 3).map((e) => (
                      <span key={e.id} className="h-1.5 w-1.5 rounded-full" style={{ background: isPicked ? '#fff' : dot(e) }} />
                    ))}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {!groups.length && <p className="text-center text-sm muted">No hay eventos en {MONTHS[ym.m]}.</p>}
      {groups.map((g) => (
        <div key={g.from} className="space-y-2">
          <h3 className="text-sm font-semibold muted">{picked ? `Día ${Number(picked.slice(8))}` : g.from === g.to ? `Día ${Number(g.from.slice(8))}` : `Semana del ${Number(g.from.slice(8))} al ${Number(g.to.slice(8))}`}</h3>
          {g.items.map((e) => (
            <Link key={e.id} to={`/eventos/evento/${e.id}`} className="card flex items-center gap-3">
              <span className="flex w-11 shrink-0 flex-col items-center rounded-xl py-1 text-white" style={{ background: dot(e) }}>
                <span className="text-lg leading-tight font-bold">{Number(e.event_date!.slice(8))}</span>
                <span className="text-[10px] uppercase">{MONTHS[Number(e.event_date!.slice(5, 7)) - 1].slice(0, 3)}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{e.name}</span>
                {e.place && <span className="block truncate text-xs muted">{e.place}</span>}
                {tagsOf(e.id).length > 0 && (
                  <span className="mt-1 flex flex-wrap gap-1">
                    {tagsOf(e.id).map((t) => (
                      <TagChip key={t.id} tag={t} small />
                    ))}
                  </span>
                )}
              </span>
            </Link>
          ))}
        </div>
      ))}
      {undated.length > 0 && !picked && (
        <p className="text-center text-xs muted">
          {undated.length} {undated.length === 1 ? 'evento' : 'eventos'} sin fecha: los verás en la lista.
        </p>
      )}
    </div>
  )
}
