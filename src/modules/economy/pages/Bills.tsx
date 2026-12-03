import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CheckCircle2, ChevronRight } from 'lucide-react'
import { money, today } from '../../../core/format'
import { Empty, PageHeader, Sheet } from '../../../core/ui'
import { billItems, billTotal } from '../bills'
import { accounts, owedTotal } from '../owed'
import { PeopleCards } from './People'
import { db } from '../db'
import { useStore } from '../store'
import { Fab } from '../components/TxList'
import type { Bill } from '../types'

const shortDay = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })

/** Listas de cobro: agrupar cosas que te tiene que pagar alguien y mandarle el total */
export function BillsPage() {
  const { data } = useStore()
  const [adding, setAdding] = useState(false)

  const sorted = [...data.bills].sort((a, b) => b.date.localeCompare(a.date))
  const open = sorted.filter((b) => !b.paid_at)
  const paid = sorted.filter((b) => b.paid_at)
  const people = accounts(data.transactions)
  const owed = owedTotal(data.transactions, data.bills, data.bill_items)
  const debtors = people.filter((a) => a.balance >= 0.005).length

  return (
    <div className="space-y-3">
      <PageHeader title="Cobros" />
      {data.bills.length === 0 && people.length === 0 ? (
        <Empty>
          Aquí ves lo que te deben. Apunta el gasto con la categoría <b>Préstamo</b> (y a quién) o <b>Regalo</b> (y entre quién lo pagáis).
          Cuando te hagan un Bizum, pulsa <b>Me ha pagado</b> en su nombre.
          <br />
          <br />
          También puedes juntar cosas en una lista y mandarla por WhatsApp o en PDF.
          {!data.billsMissing && <button className="btn-primary mx-auto mt-4" onClick={() => setAdding(true)}>Crear una lista</button>}
        </Empty>
      ) : (
        <>
          <div className="card text-center">
            <div className="text-sm muted">Te deben</div>
            <div className={`mt-1 text-3xl font-bold tabular-nums ${owed > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{money(owed)}</div>
            <div className="mt-1 text-xs muted">
              {[debtors && (debtors === 1 ? '1 persona' : `${debtors} personas`), open.length && (open.length === 1 ? '1 lista pendiente' : `${open.length} listas pendientes`)]
                .filter(Boolean)
                .join(' · ') || 'Nadie te debe nada'}
            </div>
            <div className="mt-1 text-xs muted">No cuenta en tus gastos ni en tus ingresos del mes.</div>
          </div>
          <PeopleCards accounts={people} />
          {data.billsMissing && <MissingTables />}
          {open.length > 0 && <BillGroup title="Listas pendientes" bills={open} />}
          {paid.length > 0 && <BillGroup title="Listas pagadas" bills={paid} />}
        </>
      )}
      {!data.billsMissing && <Fab onClick={() => setAdding(true)} label="Nueva lista de cobro" />}
      <NewBill open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}

function BillGroup({ title, bills }: { title: string; bills: Bill[] }) {
  const { data } = useStore()
  return (
    <div className="card py-2">
      <div className="pt-1 text-xs font-semibold uppercase tracking-wide muted">{title}</div>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {bills.map((b) => {
          const items = billItems(data.bill_items, b.id)
          return (
            <li key={b.id}>
              <Link to={`/economia/cobros/${b.id}`} className="flex items-center gap-3 py-3">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl ${b.paid_at ? 'bg-emerald-50 dark:bg-emerald-950/50' : 'bg-amber-50 dark:bg-amber-950/50'}`}>
                  {b.paid_at ? <CheckCircle2 size={20} className="text-emerald-600 dark:text-emerald-400" /> : '🧾'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{b.title}</span>
                  <span className="block truncate text-xs muted">
                    {[b.person, items.length === 1 ? '1 cosa' : `${items.length} cosas`, b.paid_at ? `pagada el ${shortDay(b.paid_at)}` : shortDay(b.date)].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className={`font-semibold tabular-nums ${b.paid_at ? 'muted' : ''}`}>{money(billTotal(items))}</span>
                <ChevronRight size={18} className="muted" />
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function NewBill({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Nueva lista de cobro">
      {open && <BillForm onDone={onClose} />}
    </Sheet>
  )
}

/** Crear o editar los datos de una lista (título, para quién, fecha y nota) */
export function BillForm({ bill, onDone }: { bill?: Bill; onDone: () => void }) {
  const { run } = useStore()
  const nav = useNavigate()
  const [title, setTitle] = useState(bill?.title ?? '')
  const [person, setPerson] = useState(bill?.person ?? '')
  const [date, setDate] = useState(bill?.date ?? today())
  const [note, setNote] = useState(bill?.note ?? '')
  const [err, setErr] = useState('')

  async function save() {
    const row = { title: title.trim(), person: person.trim(), date, note: note.trim() }
    if (!row.title) return setErr('Ponle un nombre a la lista')
    let newId = ''
    await run(async () => {
      if (bill) await db.update('bills', bill.id, row)
      else newId = (await db.insert('bills', [{ ...row, paid_at: null, tx_id: null }]))[0].id
    })
    onDone()
    if (newId) nav(`/economia/cobros/${newId}`)
  }

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save() }}>
      <label className="block">
        <span className="label">Nombre de la lista</span>
        <input className="input" autoFocus={!bill} maxLength={80} placeholder="Pedidos de Amazon" value={title} onChange={(e) => { setTitle(e.target.value); setErr('') }} />
      </label>
      <label className="block">
        <span className="label">Para quién (opcional)</span>
        <input className="input" maxLength={60} placeholder="Nombre de la persona" value={person} onChange={(e) => setPerson(e.target.value)} />
      </label>
      <label className="block">
        <span className="label">Fecha</span>
        <input className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </label>
      <label className="block">
        <span className="label">Nota al final del listado (opcional)</span>
        <textarea className="input" rows={2} maxLength={300} placeholder="Por ejemplo: me lo puedes pasar por Bizum" value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <button className="btn-primary w-full" type="submit">{bill ? 'Guardar' : 'Crear lista'}</button>
    </form>
  )
}

function MissingTables() {
  return (
    <p className="card text-sm muted">
      Las listas de cobro aún no están preparadas en la base de datos. Hay que ejecutar una vez el SQL en Supabase (SQL Editor). Lo demás funciona con normalidad.
    </p>
  )
}
