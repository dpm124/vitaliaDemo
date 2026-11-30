import { useState } from 'react'
import { Check, Pencil, Plus, Repeat } from 'lucide-react'
import { money, thisMonth } from '../../../core/format'
import { Sheet } from '../../../core/ui'
import { fixedMonths } from '../calc'
import { db } from '../db'
import { useStore } from '../store'
import type { Recurring } from '../types'
import { RecurringForm } from './RecurringForm'

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** Gastos fijos mensuales: una casilla por mes que se tacha al pagarlo */
export function FixedCosts() {
  const { data, run } = useStore()
  const [editing, setEditing] = useState<Recurring | 'new' | null>(null)
  const now = thisMonth()

  function toggle(r: Recurring, month: string, expenseId: string | null) {
    run(() =>
      expenseId
        ? db.remove('expenses', expenseId)
        : db.insert('expenses', [{ event_id: null, concept: r.concept, amount: r.amount, date: `${month}-${String(r.day).padStart(2, '0')}`, recurring_id: r.id } as never]),
    )
  }

  return (
    <section className="card">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold">
          <Repeat size={18} /> Gastos fijos
        </h2>
        <button className="text-sm font-medium text-indigo-600 dark:text-indigo-400" onClick={() => setEditing('new')}>
          <Plus size={14} className="inline" /> Añadir
        </button>
      </div>
      {!data.recurring.length && <p className="py-2 text-sm muted">Apunta aquí lo que pagas cada mes, como bodas.net. Tacharás cada mes al pagarlo y lo que falte quedará reservado.</p>}
      <div className="space-y-4">
        {data.recurring.map((r) => {
          const months = fixedMonths(r, data.expenses)
          const done = months.filter((m) => m.paid).length
          const left = (months.length - done) * r.amount
          return (
            <div key={r.id} className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-medium">{r.concept}</div>
                  <div className="text-xs muted">
                    {money(r.amount)} al mes · {done} de {months.length} pagados · quedan {money(left)}
                  </div>
                </div>
                <button className="p-1 muted" onClick={() => setEditing(r)} aria-label={`Editar ${r.concept}`}>
                  <Pencil size={16} />
                </button>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {months.map((m) => {
                  const late = !m.paid && m.month < now
                  const label = `${MONTHS[Number(m.month.slice(5)) - 1]}${m.month.slice(0, 4) !== months[0].month.slice(0, 4) || months.length > 12 ? ` ${m.month.slice(2, 4)}` : ''}`
                  return (
                    <button
                      key={m.month}
                      onClick={() => toggle(r, m.month, m.expenseId)}
                      aria-pressed={m.paid}
                      aria-label={`${label}: ${m.paid ? 'pagado, toca para desmarcar' : 'sin pagar, toca para tacharlo'}`}
                      className={`relative flex h-11 flex-col items-center justify-center rounded-lg text-xs font-medium ring-1 transition ${
                        m.paid
                          ? 'bg-indigo-600 text-white ring-transparent'
                          : late
                            ? 'bg-amber-50 text-amber-800 ring-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-800'
                            : m.month === now
                              ? 'bg-white ring-indigo-400 dark:bg-slate-900'
                              : 'bg-white ring-slate-200 dark:bg-slate-900 dark:ring-slate-700'
                      }`}
                    >
                      <span className={m.paid ? 'line-through opacity-80' : ''}>{label}</span>
                      {m.paid && <Check size={12} strokeWidth={3} />}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Nuevo gasto fijo' : 'Gasto fijo'}>
        {editing !== null && <RecurringForm key={editing === 'new' ? 'new' : editing.id} recurring={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </section>
  )
}
