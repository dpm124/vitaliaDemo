import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarHeart, ChevronRight, Plus } from 'lucide-react'
import { money, today as todayIso } from '../../../core/format'
import { Empty, Sheet } from '../../../core/ui'
import { checkEvent, dateLabel, eventSplit, status, summary, toCollect, whenLabel } from '../calc'
import { useStore } from '../store'
import { ErrorBanner, PaidBar, StatusPill } from '../components/bits'
import { EventForm } from '../components/EventForm'
import { FreeToSpend } from '../components/FreeToSpend'
import { UpcomingEvents } from '../components/UpcomingEvents'

/** Resumen: lo que ya tienes, lo que te deben y lo que tendrás cuando pasen todos los eventos */
export function SummaryPage() {
  const { data, error, clearError } = useStore()
  const nav = useNavigate()
  const [adding, setAdding] = useState(false)
  const today = todayIso()
  const m = summary(data.events, data.payments)
  const due = toCollect(data.events, data.payments)
  const wrong = data.events.filter((e) => checkEvent(e, data.payments, data.event_musicians, data.expenses).length > 0)
  // beneficio estimado: lo de cada evento menos músicos y gastos, y menos los gastos generales
  const musicians = data.event_musicians.reduce((s, l) => s + l.fee, 0)
  const costs = data.expenses.reduce((s, x) => s + x.amount, 0)
  const mine = data.events.reduce((s, e) => s + eventSplit(e, data.event_musicians, data.expenses).mine, 0) - data.expenses.filter((x) => !x.event_id).reduce((s, x) => s + x.amount, 0)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Eventos</h1>
        <button className="btn-primary" onClick={() => setAdding(true)}>
          <Plus size={18} /> Nuevo evento
        </button>
      </div>
      <ErrorBanner error={error} onClose={clearError} />
      {wrong.length > 0 && (
        <div className="rounded-2xl bg-amber-50 p-3 text-sm ring-1 ring-amber-200 dark:bg-amber-950/40 dark:ring-amber-900" role="alert">
          <b>⚠ Las cuentas no cuadran en {wrong.length === 1 ? '1 evento' : `${wrong.length} eventos`}:</b>{' '}
          {wrong.map((e, i) => (
            <span key={e.id}>
              {i > 0 && ', '}
              <Link className="font-medium text-indigo-700 underline dark:text-indigo-300" to={`/eventos/evento/${e.id}`}>
                {e.name}
              </Link>
            </span>
          ))}
          . Entra y dime si es un extra o un error.
        </div>
      )}

      {!data.events.length ? (
        <Empty>
          Aún no tienes eventos. Pulsa <b>Nuevo evento</b>, pon el total que te van a pagar y, si ya te dieron la señal, apúntala.
          <br />
          Este dinero va aparte de tu economía personal.
        </Empty>
      ) : (
        <>
          <section className="card space-y-3" aria-label="Resumen del dinero">
            <div>
              <div className="text-sm font-medium muted">Ya cobrado · lo que tienes</div>
              <div className="font-display text-4xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300">{money(m.paid)}</div>
            </div>
            <PaidBar m={m} className="h-3" />
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-pink-50 p-3 dark:bg-pink-950/30">
                <div className="text-xs font-medium muted">Pendiente de cobrar</div>
                <div className="mt-1 text-xl font-semibold tabular-nums">{money(m.pending)}</div>
              </div>
              <div className="rounded-2xl bg-pink-50 p-3 dark:bg-pink-950/30">
                <div className="text-xs font-medium muted">Total esperado</div>
                <div className="mt-1 text-xl font-semibold tabular-nums">{money(m.expected)}</div>
              </div>
            </div>
            <p className="text-xs muted">El total esperado es lo que habrás cobrado cuando pasen todos los eventos ({data.events.length}).</p>
            {(musicians > 0 || costs > 0) && (
              <Link to="/eventos/dinero" className="flex items-center justify-between rounded-2xl bg-indigo-50 p-3 dark:bg-indigo-950/40">
                <span>
                  <span className="block text-xs font-medium muted">Beneficio esperado de todos los eventos (quitando músicos y gastos)</span>
                  <span className="text-xl font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">{money(mine)}</span>
                </span>
                <ChevronRight size={18} className="muted" />
              </Link>
            )}
          </section>

          <FreeToSpend />
          <UpcomingEvents today={today} />

          <section className="card">
            <div className="mb-1 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-semibold">
                <CalendarHeart size={18} /> Por cobrar
              </h2>
              <Link to="/eventos/lista" className="flex items-center text-sm font-medium text-indigo-600 dark:text-indigo-400">
                Todos <ChevronRight size={16} />
              </Link>
            </div>
            {!due.length && <p className="py-2 text-sm muted">Todo cobrado. 🎉</p>}
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {due.map(({ event: e, money: em }) => (
                <Link key={e.id} to={`/eventos/evento/${e.id}`} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{e.name}</div>
                    <div className="truncate text-xs muted">
                      {dateLabel(e.event_date)}
                      {e.event_date && ` · ${whenLabel(today, e.event_date)}`}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold tabular-nums">{money(em.pending)}</div>
                    {status(e, em, today) === 'late' ? <StatusPill s="late" /> : <div className="text-xs muted">de {money(em.expected)}</div>}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}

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
