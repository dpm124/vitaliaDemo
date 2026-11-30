import { useMemo, useState } from 'react'
import { db } from '../db'
import { useStore } from '../store'
import { useView } from '../view'
import { parseAmount, thisMonth, today } from '../../../core/format'
import type { Kind, Transaction } from '../types'
import { DeleteButton, Sheet } from '../../../core/ui'

export function TxForm({ open, onClose, tx }: { open: boolean; onClose: () => void; tx?: Transaction | null }) {
  return (
    <Sheet open={open} onClose={onClose} title={tx ? 'Editar movimiento' : 'Nuevo movimiento'}>
      {open && <Form key={tx?.id ?? 'new'} tx={tx ?? null} onDone={onClose} />}
    </Sheet>
  )
}

function Form({ tx, onDone }: { tx: Transaction | null; onDone: () => void }) {
  const { data, run } = useStore()
  const { economyId, month } = useView()
  const economies = [...data.economies].sort((a, b) => a.sort - b.sort)
  const [kind, setKind] = useState<Kind>(tx?.kind ?? 'expense')
  const [amount, setAmount] = useState(tx ? String(tx.amount).replace('.', ',') : '')
  const [desc, setDesc] = useState(tx?.description ?? '')
  const [cat, setCat] = useState<string | null>(tx?.category_id ?? null)
  const defaultDate = month === thisMonth() ? today() : `${month}-01`
  const [date, setDate] = useState(tx?.date ?? defaultDate)
  const [eco, setEco] = useState(tx?.economy_id ?? (economyId !== 'all' ? economyId : economies[0]?.id))
  const [repeat, setRepeat] = useState(false)
  const [debt, setDebt] = useState(tx?.is_debt_payment === true)
  const ecoObj = data.economies.find((e) => e.id === eco)
  const canDebt = kind === 'income' && !!ecoObj?.settlement
  const [err, setErr] = useState('')

  const cats = useMemo(
    () => data.categories.filter((c) => c.kind === kind && (!c.archived || c.id === cat)).sort((a, b) => a.sort - b.sort),
    [data.categories, kind, cat],
  )

  async function save() {
    const n = parseAmount(amount)
    if (!Number.isFinite(n) || n < 0 || n > 1e9) return setErr('Escribe una cantidad válida')
    if (!eco) return setErr('Elige una economía')
    const isDebt = canDebt && debt
    const row = {
      economy_id: eco, kind, date, description: desc.trim(), category_id: cat, amount: n,
      // solo se envía cuando hace falta: así funciona aunque la columna aún no exista en la base de datos
      ...(isDebt || tx?.is_debt_payment ? { is_debt_payment: isDebt } : {}),
    }
    await run(async () => {
      if (tx) {
        await db.update('transactions', tx.id, row)
      } else if (repeat && !isDebt) {
        const day = Math.min(28, Number(date.slice(8, 10)))
        // el movimiento fijo se genera solo este mes y los siguientes
        await db.insert('recurring', [
          { ...row, day, start_month: date.slice(0, 7), end_month: null, last_month: null, active: true },
        ])
      } else {
        await db.insert('transactions', [{ ...row, is_fixed: false, recurring_id: null }])
      }
    })
    onDone()
  }

  async function remove() {
    if (!tx) return
    await run(() => db.remove('transactions', tx.id))
    onDone()
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {(['expense', 'income'] as const).map((k) => (
          <button
            key={k}
            className={`rounded-lg py-2 text-sm font-semibold transition ${kind === k ? (k === 'expense' ? 'bg-rose-500 text-white' : 'bg-emerald-500 text-white') : 'muted'}`}
            onClick={() => {
              setKind(k)
              setCat(null)
            }}
          >
            {k === 'expense' ? 'Gasto' : 'Ingreso'}
          </button>
        ))}
      </div>

      <div className="flex items-baseline justify-center gap-1">
        <input
          autoFocus={!tx}
          inputMode="decimal"
          placeholder="0,00"
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value)
            setErr('')
          }}
          className="w-44 bg-transparent text-center text-4xl font-bold tabular-nums outline-hidden placeholder:text-slate-300 dark:placeholder:text-slate-700"
          aria-label="Cantidad"
        />
        <span className="text-2xl font-semibold muted">€</span>
      </div>

      <div>
        <span className="label">Categoría</span>
        <div className="grid grid-cols-3 gap-2">
          {cats.map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(cat === c.id ? null : c.id)}
              className={`flex flex-col items-center gap-1 rounded-xl p-2 text-xs font-medium ring-1 transition ${cat === c.id ? 'ring-2' : 'ring-slate-200 dark:ring-slate-800'}`}
              style={cat === c.id ? { boxShadow: `inset 0 0 0 2px ${c.color}`, background: c.color + '1a' } : undefined}
            >
              <span className="text-xl">{c.icon}</span>
              <span className="line-clamp-1">{c.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="label" htmlFor="desc">Concepto</label>
        <input id="desc" maxLength={200} className="input" placeholder="Ej.: Mercadona" value={desc} onChange={(e) => setDesc(e.target.value)} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="date">Fecha</label>
          <input id="date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="eco">Economía</label>
          <select id="eco" className="input" value={eco} onChange={(e) => setEco(e.target.value)}>
            {economies.map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
        </div>
      </div>

      {canDebt && (
        <label className="flex items-center gap-3 rounded-xl bg-emerald-50 p-3 text-sm dark:bg-emerald-900/30">
          <input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={debt} onChange={(e) => setDebt(e.target.checked)} />
          <span>
            <b>Es el pago de lo que me debían</b> de meses anteriores. No cuenta como ingreso de este mes, solo rebaja la deuda con {ecoObj?.settlement_label || 'quien la paga'}.
          </span>
        </label>
      )}
      {!tx && !(canDebt && debt) && (
        <label className="flex items-center gap-3 rounded-xl bg-slate-100 p-3 text-sm dark:bg-slate-800">
          <input type="checkbox" className="h-5 w-5 accent-indigo-600" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
          <span>
            <b>Fijo:</b> repetir todos los meses
          </span>
        </label>
      )}
      {tx?.is_fixed && <p className="text-xs muted">Es un movimiento fijo. Los cambios solo afectan a este mes; el fijo se edita en Ajustes.</p>}

      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex gap-2">
        {tx && (
          <DeleteButton onConfirm={remove} />
        )}
        <button className="btn-primary flex-1" onClick={save}>
          Guardar
        </button>
      </div>
    </div>
  )
}
