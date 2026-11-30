import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { money, monthName, thisMonth } from '../../../core/format'
import { Empty, Sheet } from '../../../core/ui'
import { cashflow, dateLabel, NO_DATE, type FlowRow } from '../calc'
import { useStore } from '../store'
import type { Expense } from '../types'
import { ErrorBanner, BLUSH, PINK, WINE } from '../components/bits'
import { ExpenseForm } from '../components/ExpenseForm'
import { SendToEconomy } from '../components/SendToEconomy'
import { FixedCosts } from '../components/FixedCosts'
import { db } from '../db'

const GREY = '#94a3b8'

/** Dinero: qué entra cada mes y a dónde va (músicos, gastos o para ti), gastos del negocio y lo que debes a los músicos */
export function MoneyPage() {
  const { data, error, clearError, run } = useStore()
  const [expense, setExpense] = useState<Expense | 'new' | null>(null)
  const [past, setPast] = useState(false)
  const [sending, setSending] = useState<Expense | null>(null)
  const now = thisMonth()
  const rows = cashflow(data.events, data.payments, data.event_musicians, data.expenses, data.recurring)
  const upcoming = rows.filter((r) => r.month === NO_DATE || r.month >= now)
  const earlier = rows.filter((r) => r.month !== NO_DATE && r.month < now).reverse()

  // lo que aún debes a cada músico
  const names = new Map(data.musicians.map((m) => [m.id, m.name]))
  const events = new Map(data.events.map((e) => [e.id, e]))
  const owed = new Map<string, number>()
  for (const l of data.event_musicians) if (!l.paid_out && l.fee > 0) owed.set(l.musician_id, (owed.get(l.musician_id) ?? 0) + l.fee)
  const owedList = [...owed.entries()].map(([id, v]) => ({ name: names.get(id) ?? '—', v })).sort((a, b) => b.v - a.v)
  const expenses = data.expenses.filter((x) => !x.recurring_id).sort((a, b) => b.date.localeCompare(a.date))

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Dinero</h1>
        <button className="btn-primary" onClick={() => setExpense('new')}>
          <Plus size={18} /> Gasto
        </button>
      </div>
      <ErrorBanner error={error} onClose={clearError} />

      {!rows.length ? (
        <Empty>Cuando tengas eventos verás aquí qué dinero te entra cada mes y cuánto es para músicos, para gastos y para ti.</Empty>
      ) : (
        <section className="card">
          <h2 className="font-semibold">Lo que entra cada mes</h2>
          <Legend />
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {upcoming.map((r) => (
              <MonthLine key={r.month} r={r} now={now} />
            ))}
          </div>
          {!upcoming.length && <p className="py-2 text-sm muted">No tienes nada previsto a partir de este mes.</p>}
          {earlier.length > 0 && (
            <>
              <button className="mt-2 text-sm font-medium text-indigo-600 dark:text-indigo-400" onClick={() => setPast(!past)}>
                {past ? 'Ocultar meses anteriores' : `Ver meses anteriores (${earlier.length})`}
              </button>
              {past && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {earlier.map((r) => (
                    <MonthLine key={r.month} r={r} now={now} />
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      <FixedCosts />

      {owedList.length > 0 && (
        <section className="card">
          <h2 className="mb-1 font-semibold">Por pagar a músicos</h2>
          {owedList.map((o) => (
            <div key={o.name} className="flex justify-between py-1 text-sm">
              <span>{o.name}</span>
              <span className="tabular-nums">{money(o.v)}</span>
            </div>
          ))}
          <p className="mt-1 text-xs muted">Márcalo como pagado en la ficha de cada evento.</p>
        </section>
      )}

      <section className="card">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="font-semibold">Gastos del negocio</h2>
          <button className="text-sm font-medium text-indigo-600 dark:text-indigo-400" onClick={() => setExpense('new')}>
            + Añadir
          </button>
        </div>
        {!expenses.length && <p className="py-2 text-sm muted">Sin gastos. Apunta aquí cosas como la suscripción a bodas.net o el transporte de un evento.</p>}
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {expenses.map((x) => {
            const ev = x.event_id ? events.get(x.event_id) : null
            return (
              <div key={x.id} className="flex items-center gap-2 py-2">
                <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setExpense(x)}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{x.concept}</div>
                    <div className="truncate text-xs muted">
                      {dateLabel(x.date)} · {ev ? ev.name : 'General'}
                    </div>
                  </div>
                  <span className="font-semibold tabular-nums">{money(x.amount)}</span>
                </button>
                {/* los gastos de un evento ya se restan de tu parte de ese evento: solo se pasan los generales */}
                {!ev && (
                  <button className={`chip shrink-0 px-2 py-1 text-xs ${x.econ_tx_id ? 'text-emerald-700 dark:text-emerald-400' : 'bg-slate-100 dark:bg-slate-800'}`} onClick={() => setSending(x)} title="Pasar a Economía">
                    {x.econ_tx_id ? '✓ Economía' : '→ Economía'}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <Sheet open={sending !== null} onClose={() => setSending(null)} title="Pasar gasto a Economía">
        {sending && (
          <SendToEconomy
            kind="expense"
            amount={sending.amount}
            description={sending.concept}
            date={sending.date}
            txId={sending.econ_tx_id}
            onSent={(tx) => run(() => db.update('expenses', sending.id, { econ_tx_id: tx })).then(() => setSending(null))}
          />
        )}
      </Sheet>
      <Sheet open={expense !== null} onClose={() => setExpense(null)} title={expense === 'new' ? 'Nuevo gasto' : 'Gasto'}>
        {expense !== null && <ExpenseForm key={expense === 'new' ? 'new' : expense.id} expense={expense === 'new' ? undefined : expense} onDone={() => setExpense(null)} />}
      </Sheet>
    </div>
  )
}

function Legend() {
  const item = (c: string, t: string) => (
    <span className="inline-flex items-center gap-1">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} /> {t}
    </span>
  )
  return (
    <div className="mb-1 mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs muted">
      {item(WINE, 'Para ti')}
      {item(PINK, 'Músicos')}
      {item(GREY, 'Gastos')}
    </div>
  )
}

/** Un mes: lo que entra (cobrado + previsto) y una barra con a dónde va */
function MonthLine({ r, now }: { r: FlowRow; now: string }) {
  const inflow = r.received + r.expected
  const base = Math.max(inflow, r.musicians + r.expenses, 1)
  const seg = (v: number, c: string) => (v > 0 ? <div style={{ width: `${(v / base) * 100}%`, background: c }} /> : null)
  const label = r.month === NO_DATE ? 'Sin fecha' : r.month === now ? `${monthName(r.month)} (este mes)` : monthName(r.month)
  return (
    <div className="space-y-1.5 py-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-medium first-letter:uppercase">{label}</span>
        <span className="font-semibold tabular-nums">{money(inflow)}</span>
      </div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full" style={{ background: BLUSH }}>
        {seg(Math.max(0, r.mine), WINE)}
        {seg(r.musicians, PINK)}
        {seg(r.expenses, GREY)}
      </div>
      <div className="flex flex-wrap gap-x-3 text-xs muted tabular-nums">
        {r.received > 0 && <span>Cobrado {money(r.received)}</span>}
        {r.expected > 0 && <span>Previsto {money(r.expected)}</span>}
        {r.musicians > 0 && <span>Músicos −{money(r.musicians)}</span>}
        {r.expenses > 0 && <span>Gastos −{money(r.expenses)}</span>}
        <span className={`font-semibold ${r.mine < 0 ? 'text-rose-600' : 'text-indigo-700 dark:text-indigo-300'}`}>Para ti {money(r.mine)}</span>
      </div>
      {r.month === NO_DATE && (
        <p className="text-xs muted">
          Eventos sin fecha: ponles fecha en <Link className="font-medium text-indigo-600 dark:text-indigo-400" to="/eventos/lista">Eventos</Link> para saber cuándo entra.
        </p>
      )}
    </div>
  )
}
