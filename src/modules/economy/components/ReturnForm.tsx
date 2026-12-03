import { useMemo, useState } from 'react'
import { PackageCheck, PackageOpen, Search, Truck } from 'lucide-react'
import { money, parseAmount, shortDate, today } from '../../../core/format'
import { DeleteButton, Sheet } from '../../../core/ui'
import { db } from '../db'
import { useStore } from '../store'
import { ownEconomiesFirst } from '../calc'
import { friendlyReturnsError, maxReturn } from '../returns'
import { RETURN_STATUS, type Return, type ReturnStatus, type Transaction } from '../types'

/**
 * Apuntar o editar una devolución.
 * - `tx`: el gasto que devuelves (desde el movimiento, "Marcar para devolver").
 * - Sin `tx` ni `ret`: nueva devolución; puedes buscar el gasto o apuntarla suelta.
 */
export function ReturnSheet({ open, onClose, ret, tx }: { open: boolean; onClose: () => void; ret?: Return | null; tx?: Transaction | null }) {
  return (
    <Sheet open={open} onClose={onClose} title={ret ? 'Editar devolución' : 'Nueva devolución'}>
      {open && <Form key={ret?.id ?? tx?.id ?? 'new'} ret={ret ?? null} tx={tx ?? null} onDone={onClose} />}
    </Sheet>
  )
}

const STATUS_ICON = { pending: PackageOpen, sent: Truck, refunded: PackageCheck } as const

function Form({ ret, tx: initialTx, onDone }: { ret: Return | null; tx: Transaction | null; onDone: () => void }) {
  const { data, run } = useStore()
  const economies = ownEconomiesFirst(data.economies)
  const txById = useMemo(() => new Map(data.transactions.map((t) => [t.id, t])), [data.transactions])
  const [tx, setTx] = useState<Transaction | null>(initialTx ?? (ret?.tx_id ? (txById.get(ret.tx_id) ?? null) : null))
  // nueva y sin gasto elegido: primero se ofrece buscarlo
  const [picking, setPicking] = useState(!ret && !initialTx)
  const [description, setDescription] = useState(ret?.description ?? initialTx?.description ?? '')
  const [store, setStore] = useState(ret?.store ?? '')
  const [amount, setAmount] = useState(ret ? fmt(ret.amount) : initialTx ? fmt(maxReturn(initialTx)) : '')
  const [date, setDate] = useState(ret?.date ?? initialTx?.date ?? today())
  const [eco, setEco] = useState(ret?.economy_id ?? initialTx?.economy_id ?? economies[0]?.id ?? '')
  const [status, setStatus] = useState<ReturnStatus>(ret?.status ?? 'pending')
  const [notes, setNotes] = useState(ret?.notes ?? '')
  const [deadline, setDeadline] = useState(ret?.deadline ?? '')
  const [place, setPlace] = useState(ret?.place ?? '')
  const [err, setErr] = useState('')
  const stores = useMemo(() => [...new Set(data.returns.map((r) => r.store.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), [data.returns])

  function choose(t: Transaction) {
    setTx(t)
    setDescription(t.description)
    setAmount(fmt(maxReturn(t)))
    setDate(t.date)
    setEco(t.economy_id)
    setPicking(false)
  }

  async function save() {
    const n = Math.round(parseAmount(amount) * 100) / 100
    if (!description.trim()) return setErr('Escribe qué devuelves')
    if (!Number.isFinite(n) || n <= 0 || n > 1e9) return setErr('Escribe cuánto te tienen que devolver')
    if (tx && n > maxReturn(tx) + 0.001) return setErr(`No puede ser más que el gasto (${money(maxReturn(tx))})`)
    if (!eco) return setErr('Elige una libreta')
    const row = {
      economy_id: tx?.economy_id ?? eco,
      tx_id: tx?.id ?? null,
      description: description.trim().slice(0, 200),
      store: store.trim().slice(0, 60),
      amount: n,
      date: tx?.date ?? date,
      status,
      // cada estado guarda su fecha; si vuelves atrás, se borra la del estado que deshaces
      sent_at: status === 'pending' ? null : (ret?.sent_at ?? today()),
      refunded_at: status === 'refunded' ? (ret?.refunded_at ?? today()) : null,
      notes: notes.trim().slice(0, 500),
      // columnas nuevas: solo se envían si hay algo (así funciona aunque falte el SQL)
      ...(deadline || ret?.deadline ? { deadline: deadline || null } : {}),
      ...(place.trim() || ret?.place ? { place: place.trim().slice(0, 200) } : {}),
    }
    let failed = ''
    await run(async () => {
      try {
        if (ret) await db.update('returns', ret.id, row)
        else await db.insert('returns', [row])
      } catch (e) {
        failed = friendlyReturnsError(e)
      }
    })
    if (failed) return setErr(failed)
    onDone()
  }

  async function remove() {
    if (!ret) return
    await run(() => db.remove('returns', ret.id))
    onDone()
  }

  if (data.returnsMissing)
    return <p className="text-sm muted">Las devoluciones aún no están preparadas en la base de datos. Hay que ejecutar una vez el SQL de devoluciones en Supabase (SQL Editor). Lo demás funciona con normalidad.</p>

  if (picking) return <PickExpense onPick={choose} onLoose={() => setPicking(false)} />

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save() }}>
      {tx ? (
        <div className="flex items-center gap-3 rounded-xl bg-slate-100 p-3 text-sm dark:bg-slate-800">
          <span className="min-w-0 flex-1">
            <span className="block text-xs muted">Gasto que devuelves</span>
            <span className="block truncate font-medium">{tx.description || 'Gasto'} · {shortDate(tx.date)}</span>
          </span>
          <span className="font-semibold tabular-nums">{money(tx.amount)}</span>
          {!initialTx && !ret?.tx_id && (
            <button type="button" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400" onClick={() => { setTx(null); setPicking(true) }}>Cambiar</button>
          )}
        </div>
      ) : (
        !ret && (
          <p className="rounded-xl bg-sky-50 p-3 text-sm dark:bg-sky-900/30">
            Va suelta, sin gasto. Resta de los gastos del mes de la fecha que pongas.{' '}
            <button type="button" className="font-semibold text-indigo-600 underline dark:text-indigo-400" onClick={() => setPicking(true)}>Buscar el gasto</button>
          </p>
        )
      )}

      <label className="block">
        <span className="label">Qué devuelves</span>
        <input className="input" maxLength={200} placeholder="Ej.: Zapatillas talla 43" value={description} onChange={(e) => { setDescription(e.target.value); setErr('') }} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">Tienda</span>
          <input className="input" list="return-stores" maxLength={60} placeholder="Ej.: Amazon" value={store} onChange={(e) => setStore(e.target.value)} />
          <datalist id="return-stores">{stores.map((s) => <option key={s} value={s} />)}</datalist>
        </label>
        <label className="block">
          <span className="label">Te devuelven (€)</span>
          <input className="input text-right font-semibold tabular-nums" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => { setAmount(e.target.value); setErr('') }} />
        </label>
      </div>
      {!tx && (
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="label">Fecha de la compra</span>
            <input className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </label>
          <label className="block">
            <span className="label">Libreta</span>
            <select className="input" value={eco} onChange={(e) => setEco(e.target.value)}>
              {economies.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </label>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">Devolver antes del</span>
          <input className="input" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </label>
        <label className="block">
          <span className="label">Dónde devolverlo</span>
          <input className="input" maxLength={200} placeholder="Ej.: Correos, locker…" value={place} onChange={(e) => setPlace(e.target.value)} />
        </label>
      </div>

      <div>
        <span className="label">Cómo va</span>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Cómo va la devolución">
          {(Object.keys(RETURN_STATUS) as ReturnStatus[]).map((k) => {
            const Icon = STATUS_ICON[k]
            const on = status === k
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setStatus(k)}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl p-2 text-xs font-semibold ring-1 transition ${on ? STATUS_ON[k] : 'ring-slate-200 muted dark:ring-slate-800'}`}
              >
                <Icon size={20} />
                {RETURN_STATUS[k].short}
              </button>
            )
          })}
        </div>
      </div>

      <label className="block">
        <span className="label">Nota (opcional)</span>
        <textarea className="input resize-y" rows={2} maxLength={500} placeholder="Ej.: dejar en el punto de recogida antes del día 15" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>

      <p className="text-xs muted">
        Desde ya, {money(parseAmount(amount) || 0)} dejan de contar como gasto{tx ? ` en ${monthOf(tx.date)}` : ''}. Cuando te reembolsen no hace falta apuntar ningún ingreso. Si al final te lo quedas, borra la devolución.
      </p>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex gap-2">
        {ret && <DeleteButton onConfirm={remove} />}
        <button className="btn-primary flex-1" type="submit">{ret ? 'Guardar' : 'Apuntar devolución'}</button>
      </div>
    </form>
  )
}

const STATUS_ON: Record<ReturnStatus, string> = {
  pending: 'bg-amber-50 text-amber-800 ring-2 ring-amber-400 dark:bg-amber-900/30 dark:text-amber-300',
  sent: 'bg-sky-50 text-sky-800 ring-2 ring-sky-400 dark:bg-sky-900/30 dark:text-sky-300',
  refunded: 'bg-emerald-50 text-emerald-800 ring-2 ring-emerald-400 dark:bg-emerald-900/30 dark:text-emerald-300',
}

const fmt = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')
const monthOf = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString('es-ES', { month: 'long' })

/** Buscar el gasto que vas a devolver (los últimos que aún no están marcados) */
function PickExpense({ onPick, onLoose }: { onPick: (t: Transaction) => void; onLoose: () => void }) {
  const { data } = useStore()
  const [q, setQ] = useState('')
  const taken = useMemo(() => new Set(data.returns.map((r) => r.tx_id).filter(Boolean)), [data.returns])
  const list = useMemo(() => {
    const query = q.trim().toLowerCase()
    return data.transactions
      .filter((t) => t.kind === 'expense' && !taken.has(t.id) && maxReturn(t) > 0)
      .filter((t) => !query || t.description.toLowerCase().includes(query) || !!t.notes?.toLowerCase().includes(query) || String(t.amount).includes(query.replace(',', '.')))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 30)
  }, [data.transactions, taken, q])
  return (
    <div className="space-y-3">
      <p className="text-sm muted">¿Qué gasto vas a devolver? Búscalo por nombre o importe.</p>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 muted" />
        <input className="input pl-10" autoFocus placeholder="Ej.: Amazon" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
        {list.map((t) => (
          <li key={t.id}>
            <button className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => onPick(t)}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{t.description || 'Sin concepto'}</span>
                <span className="block text-xs muted">{shortDate(t.date)}</span>
              </span>
              <span className="font-semibold tabular-nums">{money(t.amount)}</span>
            </button>
          </li>
        ))}
        {!list.length && <li className="py-3 text-sm muted">No hay gastos que coincidan.</li>}
      </ul>
      <button className="btn-ghost w-full" onClick={onLoose}>No lo encuentro: apuntarla suelta</button>
    </div>
  )
}
