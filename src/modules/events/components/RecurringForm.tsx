import { useState } from 'react'
import { DeleteButton } from '../../../core/ui'
import { parseAmount, thisMonth } from '../../../core/format'
import { db } from '../db'
import { useStore } from '../store'
import type { Recurring } from '../types'

/** Crear o editar un gasto fijo mensual (p. ej. bodas.net) */
export function RecurringForm({ recurring, onDone }: { recurring?: Recurring; onDone: () => void }) {
  const { run } = useStore()
  const [concept, setConcept] = useState(recurring?.concept ?? '')
  const [amount, setAmount] = useState(recurring ? String(recurring.amount).replace('.', ',') : '')
  const [start, setStart] = useState(recurring?.start_month ?? thisMonth())
  const [months, setMonths] = useState(String(recurring?.months ?? 12))
  const [day, setDay] = useState(String(recurring?.day ?? 1))
  const [err, setErr] = useState('')

  async function save() {
    const c = concept.trim()
    if (!c) return setErr('Pon qué es (por ejemplo, "bodas.net").')
    const a = parseAmount(amount)
    if (!Number.isFinite(a) || a <= 0) return setErr('Pon lo que pagas cada mes.')
    const n = Math.round(Number(months))
    if (!(n >= 1 && n <= 120)) return setErr('Los meses van de 1 a 120.')
    const d = Math.min(28, Math.max(1, Math.round(Number(day)) || 1))
    if (!/^\d{4}-\d{2}$/.test(start)) return setErr('Elige el mes en que empieza.')
    const row = { concept: c.slice(0, 80), amount: Math.round(a * 100) / 100, start_month: start, months: n, day: d }
    const ok = await run(() => (recurring ? db.update('recurring', recurring.id, row) : db.insert('recurring', [row])))
    if (ok) onDone()
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 block">
          <span className="label">Concepto</span>
          <input className="input" value={concept} maxLength={80} onChange={(e) => setConcept(e.target.value)} placeholder="Suscripción bodas.net" autoFocus={!recurring} />
        </label>
        <label className="block">
          <span className="label">Cada mes (€)</span>
          <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="30" />
        </label>
        <label className="block">
          <span className="label">Día de pago</span>
          <input className="input" inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value)} placeholder="1" />
        </label>
        <label className="block">
          <span className="label">Desde</span>
          <input className="input" type="month" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="block">
          <span className="label">Cuántos meses</span>
          <input className="input" inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} placeholder="12" />
        </label>
      </div>
      <p className="text-xs muted">Los meses que aún no has pagado quedan reservados del dinero que cobras, para que no te los gastes.</p>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex gap-2">
        {recurring && <DeleteButton label="Borrar gasto fijo" onConfirm={() => run(() => db.remove('recurring', recurring.id)).then((ok) => ok && onDone())} />}
        <button className="btn-primary flex-1" onClick={save}>
          Guardar
        </button>
      </div>
    </div>
  )
}
