import { useState } from 'react'
import { DeleteButton } from '../../../core/ui'
import { money, parseAmount, today } from '../../../core/format'
import { db } from '../db'
import { useStore } from '../store'
import type { Payment } from '../types'

const LABELS = ['Señal', 'Resto', 'Otro pago']

/** Apuntar (o corregir) un cobro de un evento */
export function PaymentForm({ eventId, pending, payment, hasPayments, onDone }: { eventId: string; pending: number; payment?: Payment; hasPayments: boolean; onDone: () => void }) {
  const { run } = useStore()
  const first = payment?.label ?? (hasPayments ? 'Resto' : 'Señal')
  const [label, setLabel] = useState(first)
  const [amount, setAmount] = useState(payment ? String(payment.amount).replace('.', ',') : first === 'Resto' && pending > 0 ? String(pending).replace('.', ',') : '')
  const [date, setDate] = useState(payment ? (payment.date ?? '') : today())
  const [received, setReceived] = useState(payment?.received ?? true)
  const [err, setErr] = useState('')

  function pick(l: string) {
    setLabel(l)
    // "Resto" suele ser todo lo que falta: lo rellenamos
    if (l === 'Resto' && !payment && pending > 0) setAmount(String(pending).replace('.', ','))
  }

  async function save() {
    const a = parseAmount(amount)
    if (!Number.isFinite(a) || a <= 0) return setErr('Pon cuánto te han pagado.')
    if (!received && !date) return setErr('Pon cuándo esperas cobrarlo.')
    const row = { amount: Math.round(a * 100) / 100, date: date || null, label: label.trim().slice(0, 30), received }
    const ok = await run(() => (payment ? db.update('payments', payment.id, row) : db.insert('payments', [{ ...row, event_id: eventId }])))
    if (ok) onDone()
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {([true, false] as const).map((r) => (
          <button key={String(r)} className={`rounded-lg py-2 text-sm font-medium ${received === r ? 'bg-white shadow-xs dark:bg-slate-900' : 'muted'}`} onClick={() => setReceived(r)}>
            {r ? 'Ya cobrado' : 'Previsto'}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {LABELS.map((l) => (
          <button key={l} className={`chip ${label === l ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`} onClick={() => pick(l)}>
            {l}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">Importe (€)</span>
          <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="200" autoFocus={!payment} />
        </label>
        <label className="block">
          <span className="label">{received ? 'Fecha del pago' : 'Cuándo lo esperas'}</span>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      {!payment && pending > 0 && <p className="text-sm muted">Le falta por pagar {money(pending)}.</p>}
      {!received && <p className="text-sm muted">Un pago previsto no cuenta como cobrado hasta que lo marques como «Ya cobrado».</p>}
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex gap-2">
        {payment && <DeleteButton label="Borrar cobro" onConfirm={() => run(() => db.remove('payments', payment.id)).then((ok) => ok && onDone())} />}
        <button className="btn-primary flex-1" onClick={save}>
          {received ? 'Guardar cobro' : 'Guardar previsto'}
        </button>
      </div>
    </div>
  )
}
