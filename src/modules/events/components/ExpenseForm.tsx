import { useState } from 'react'
import { DeleteButton } from '../../../core/ui'
import { parseAmount, today } from '../../../core/format'
import { byDate } from '../calc'
import { db } from '../db'
import { useStore } from '../store'
import type { Expense } from '../types'

const GENERAL = ['bodas.net', 'Publicidad', 'Equipo', 'Partituras']
const OF_EVENT = ['Transporte', 'Gasolina', 'Comida', 'Alquiler de equipo']

/** Apuntar un gasto del negocio, general o de un evento */
export function ExpenseForm({ expense, eventId, onDone }: { expense?: Expense; eventId?: string | null; onDone: () => void }) {
  const { data, run } = useStore()
  const [ev, setEv] = useState<string | null>(expense?.event_id ?? eventId ?? null)
  const [concept, setConcept] = useState(expense?.concept ?? '')
  const [amount, setAmount] = useState(expense ? String(expense.amount).replace('.', ',') : '')
  const [date, setDate] = useState(expense?.date ?? today())
  const [err, setErr] = useState('')
  const used = [...new Set(data.expenses.map((x) => x.concept))]
  const chips = [...new Set([...(ev ? OF_EVENT : GENERAL), ...used])].slice(0, 10)

  async function save() {
    const c = concept.trim()
    if (!c) return setErr('Pon en qué ha sido el gasto.')
    const a = parseAmount(amount)
    if (!Number.isFinite(a) || a <= 0) return setErr('Pon el importe.')
    if (!date) return setErr('Pon la fecha.')
    const row = { event_id: ev, concept: c.slice(0, 80), amount: Math.round(a * 100) / 100, date }
    const ok = await run(() => (expense ? db.update('expenses', expense.id, row) : db.insert('expenses', [row])))
    if (ok) onDone()
  }

  return (
    <div className="space-y-4">
      <label className="block">
        <span className="label">De qué evento</span>
        <select className="input" value={ev ?? ''} onChange={(e) => setEv(e.target.value || null)}>
          <option value="">General del negocio (no es de un evento)</option>
          {[...data.events].sort(byDate).map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </label>
      <div>
        <label className="block">
          <span className="label">Concepto</span>
          <input className="input" value={concept} maxLength={80} onChange={(e) => setConcept(e.target.value)} placeholder={ev ? 'Gasolina' : 'Suscripción bodas.net'} autoFocus={!expense} />
        </label>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button key={c} type="button" className={`chip px-2.5 py-1 text-xs ${concept === c ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`} onClick={() => setConcept(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">Importe (€)</span>
          <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="30" />
        </label>
        <label className="block">
          <span className="label">Fecha</span>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex gap-2">
        {expense && <DeleteButton label="Borrar gasto" onConfirm={() => run(() => db.remove('expenses', expense.id)).then((ok) => ok && onDone())} />}
        <button className="btn-primary flex-1" onClick={save}>
          Guardar gasto
        </button>
      </div>
    </div>
  )
}
