import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, ExternalLink, Link2, ListPlus, Pencil, Send } from 'lucide-react'
import { money, parseAmount, today } from '../../../core/format'
import { DeleteButton, Empty, Sheet, useConfirm, useUndo } from '../../../core/ui'
import { billItems, billTotal } from '../bills'
import { db } from '../db'
import { useStore } from '../store'
import { BillForm } from './Bills'
import type { Bill, BillItem } from '../types'
import { accounts, assignPayment, friendlyDbError, personKey, sharesOf, withoutPayment } from '../owed'
import { ownEconomiesFirst } from '../calc'

const day = (iso: string, year = false) =>
  new Date(iso + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) })

export function BillPage() {
  const { id } = useParams()
  const { data, run } = useStore()
  const nav = useNavigate()
  const [editing, setEditing] = useState(false)
  const [item, setItem] = useState<BillItem | null>(null)
  const [paying, setPaying] = useState(false)
  const [picking, setPicking] = useState(false)
  const [confirm, confirmUi] = useConfirm()
  const [notify, undoUi] = useUndo()
  const bill = data.bills.find((b) => b.id === id)
  if (!bill) return <Empty>Esta lista no existe.</Empty>
  const items = billItems(data.bill_items, bill.id)
  const total = billTotal(items)
  const locked = !!bill.paid_at

  async function unpay(b: Bill, ask = true) {
    if (ask) {
      const hasTx = !!b.tx_id && data.transactions.some((t) => t.id === b.tx_id)
      const ok = await confirm({
        title: '¿Marcar como pendiente?',
        message: <>La lista «{b.title}» volverá a estar sin pagar{hasTx ? ' y se borrará el movimiento que se apuntó al cobrarla' : ''}.</>,
        confirmLabel: 'Sí, pendiente',
        tone: 'danger',
      })
      if (!ok) return
    }
    await run(async () => {
      // si al cobrarla se apuntó un ingreso (o la devolución), se quita para no contarlo dos veces
      if (b.tx_id && data.transactions.some((t) => t.id === b.tx_id)) {
        // quita también lo que ese pago tenía asignado a los gastos de la lista
        for (const t of data.transactions)
          if (sharesOf(t).some((x) => x.paid_by?.some((p) => p.tx === b.tx_id))) await db.update('transactions', t.id, { owed_split: withoutPayment(t, b.tx_id) })
        await db.remove('transactions', b.tx_id)
      }
      await db.update('bills', b.id, { paid_at: null, tx_id: null })
    })
  }

  return (
    <div className="space-y-4">
      <Link to="/economia/cobros" className="flex items-center gap-1 text-sm muted"><ArrowLeft size={16} /> Cobros</Link>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{bill.title}</h1>
          <p className="muted">{[bill.person && `Para ${bill.person}`, day(bill.date, true)].filter(Boolean).join(' · ')}</p>
        </div>
        <button className="btn-ghost shrink-0 py-2 text-sm" onClick={() => setEditing(true)}><Pencil size={16} /> Editar</button>
      </div>

      {locked && (
        <div className="card flex items-center gap-3 border-l-4 border-emerald-500">
          <CheckCircle2 className="shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div className="min-w-0 flex-1 text-sm">
            <b>Pagada el {day(bill.paid_at!, true)}</b>
            {bill.tx_id && <div className="muted">Apuntada en Movimientos.</div>}
          </div>
          <button className="btn-ghost py-2 text-sm" onClick={() => unpay(bill)}>Marcar pendiente</button>
        </div>
      )}

      <div className="card py-2">
        {items.length === 0 ? (
          <p className="py-4 text-center text-sm muted">Aún no hay nada. Añade abajo lo que te tiene que pagar.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((i) => (
              <li key={i.id}>
                <button className="flex w-full items-center gap-3 py-3 text-left disabled:cursor-default" disabled={locked} onClick={() => setItem(i)}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{i.description}</span>
                    {(i.date || i.link || i.tx_id) && (
                      <span className="flex items-center gap-1 text-xs muted">
                        {i.date && day(i.date)}
                        {i.tx_id && <Link2 size={12} aria-label="Viene de un gasto que te deben" />}
                        {i.link && <ExternalLink size={12} aria-label="Tiene enlace" />}
                      </span>
                    )}
                  </span>
                  <span className="font-medium tabular-nums">{money(Number(i.amount))}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-baseline justify-between border-t border-slate-200 pt-3 pb-1 dark:border-slate-700">
          <span className="font-semibold">Total</span>
          <span className="text-2xl font-bold tabular-nums">{money(total)}</span>
        </div>
      </div>

      {!locked && <QuickAdd billId={bill.id} nextSort={items.length ? Math.max(...items.map((i) => i.sort)) + 1 : 0} />}
      {!locked && (
        <button className="btn-ghost w-full" onClick={() => setPicking(true)}>
          <ListPlus size={18} /> Añadir gastos que {bill.person ? `te debe ${bill.person}` : 'te deben'}
        </button>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <button className="btn-primary w-full" disabled={!items.length} onClick={() => nav(`/economia/cobros/${bill.id}/listado`)}>
          <Send size={18} /> Emitir listado
        </button>
        {!locked && (
          <button className="btn-ghost w-full" disabled={!items.length} onClick={() => setPaying(true)}>
            <CheckCircle2 size={18} /> Ya me lo ha pagado
          </button>
        )}
      </div>

      <Sheet open={editing} onClose={() => setEditing(false)} title="Editar lista">
        {editing && (
          <div className="space-y-4">
            <BillForm bill={bill} onDone={() => setEditing(false)} />
            <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
              <span className="text-sm muted">Borrar la lista y sus líneas</span>
              <DeleteButton label="Borrar lista" onConfirm={async () => { setEditing(false); await run(() => db.remove('bills', bill.id)); nav('/economia/cobros') }} />
            </div>
          </div>
        )}
      </Sheet>
      <Sheet open={!!item} onClose={() => setItem(null)} title="Editar línea">
        {item && <ItemForm item={item} onDone={() => setItem(null)} />}
      </Sheet>
      <Sheet open={picking} onClose={() => setPicking(false)} title="Añadir lo que te deben">
        {picking && <PickOwed bill={bill} items={items} onDone={() => setPicking(false)} />}
      </Sheet>
      <Sheet open={paying} onClose={() => setPaying(false)} title="Marcar como pagada">
        {paying && (
          <PayForm
            bill={bill}
            total={total}
            onDone={(paid) => {
              setPaying(false)
              if (paid) notify(`Lista marcada como pagada (${money(total)})`, () => unpay(paid, false))
            }}
          />
        )}
      </Sheet>
      {confirmUi}
      {undoUi}
    </div>
  )
}

/** Añadir una línea rápido: concepto + importe e Intro */
function QuickAdd({ billId, nextSort }: { billId: string; nextSort: number }) {
  const { run } = useStore()
  const [desc, setDesc] = useState('')
  const [amount, setAmount] = useState('')
  const [err, setErr] = useState('')

  async function add() {
    const n = parseAmount(amount)
    if (!desc.trim()) return setErr('Escribe qué es')
    if (!Number.isFinite(n) || n < 0 || n > 1e9) return setErr('Escribe un importe válido')
    await run(() => db.insert('bill_items', [{ bill_id: billId, description: desc.trim(), amount: Math.round(n * 100) / 100, date: null, link: '', sort: nextSort }]))
    setDesc('')
    setAmount('')
    setErr('')
    document.getElementById('bill-new-desc')?.focus()
  }

  return (
    <form className="card space-y-2" onSubmit={(e) => { e.preventDefault(); add() }}>
      <span className="label">Añadir a la lista</span>
      <div className="flex gap-2">
        <input id="bill-new-desc" className="input min-w-0 flex-1" maxLength={200} placeholder="Qué es (p. ej. funda del móvil)" value={desc} onChange={(e) => { setDesc(e.target.value); setErr('') }} />
        <input className="input w-28 text-right tabular-nums" inputMode="decimal" placeholder="0,00 €" aria-label="Importe" value={amount} onChange={(e) => { setAmount(e.target.value); setErr('') }} />
      </div>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <button className="btn-primary w-full" type="submit">Añadir</button>
      <p className="text-xs muted">Toca una línea para cambiarla, ponerle fecha o el enlace del pedido.</p>
    </form>
  )
}

function ItemForm({ item, onDone }: { item: BillItem; onDone: () => void }) {
  const { run } = useStore()
  const [desc, setDesc] = useState(item.description)
  const [amount, setAmount] = useState(String(item.amount).replace('.', ','))
  const [date, setDate] = useState(item.date ?? '')
  const [link, setLink] = useState(item.link)
  const [err, setErr] = useState('')

  async function save() {
    const n = parseAmount(amount)
    const l = link.trim()
    if (!desc.trim()) return setErr('Escribe qué es')
    if (!Number.isFinite(n) || n < 0 || n > 1e9) return setErr('Escribe un importe válido')
    if (l && !/^https?:\/\//i.test(l)) return setErr('El enlace tiene que empezar por https://')
    await run(() => db.update('bill_items', item.id, { description: desc.trim(), amount: Math.round(n * 100) / 100, date: date || null, link: l }))
    onDone()
  }

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save() }}>
      <label className="block">
        <span className="label">Qué es</span>
        <input className="input" maxLength={200} value={desc} onChange={(e) => { setDesc(e.target.value); setErr('') }} />
      </label>
      <label className="block">
        <span className="label">Importe (€)</span>
        <input className="input tabular-nums" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setErr('') }} />
      </label>
      <label className="block">
        <span className="label">Fecha (opcional)</span>
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label className="block">
        <span className="label">Enlace del pedido (opcional)</span>
        <input className="input" type="url" maxLength={500} placeholder="https://…" value={link} onChange={(e) => { setLink(e.target.value); setErr('') }} />
      </label>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex gap-2">
        <button className="btn-primary flex-1" type="submit">Guardar</button>
        <DeleteButton label="Quitar de la lista" onConfirm={async () => { await run(() => db.remove('bill_items', item.id)); onDone() }} />
      </div>
    </form>
  )
}

/** Elegir gastos pendientes de esta persona para que sumen en la lista */
function PickOwed({ bill, items, onDone }: { bill: Bill; items: BillItem[]; onDone: () => void }) {
  const { data, run } = useStore()
  const used = new Set(items.map((i) => i.tx_id).filter(Boolean))
  const acc = accounts(data.transactions).find((a) => a.key === personKey(bill.person))
  const options = (acc?.items ?? []).filter((i) => i.left > 0 && !used.has(i.tx.id))
  const [sel, setSel] = useState<Set<string>>(() => new Set(options.map((o) => o.tx.id)))
  const [err, setErr] = useState('')
  const sum = options.filter((o) => sel.has(o.tx.id)).reduce((s, o) => s + o.left, 0)

  async function add() {
    let failed = ''
    let sort = items.length ? Math.max(...items.map((i) => i.sort)) + 1 : 0
    await run(async () => {
      try {
        await db.insert(
          'bill_items',
          options.filter((o) => sel.has(o.tx.id)).map((o) => ({ bill_id: bill.id, description: (o.tx.description || 'Gasto').slice(0, 200), amount: o.left, date: o.tx.date, link: '', sort: sort++, tx_id: o.tx.id })),
        )
      } catch (e) {
        failed = friendlyDbError(e)
      }
    })
    if (failed) return setErr(failed)
    onDone()
  }

  if (!options.length)
    return (
      <p className="text-sm muted">
        {bill.person ? `${bill.person} no tiene` : 'No hay'} gastos pendientes de devolver{bill.person ? '' : ' sin nombre'}. Márcalos al apuntar el gasto con <b>Me lo tienen que devolver</b>
        {bill.person ? ` y escribe "${bill.person}" en quién te lo debe.` : ', o pon para quién es la lista.'}
      </p>
    )
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {options.map((o) => (
          <li key={o.tx.id}>
            <label className="flex items-center gap-3 py-2">
              <input type="checkbox" className="h-5 w-5 accent-amber-500" checked={sel.has(o.tx.id)}
                onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(o.tx.id); else n.delete(o.tx.id); setSel(n) }} />
              <span className="min-w-0 flex-1 truncate">{o.tx.description || 'Gasto'} <span className="text-xs muted">· {day(o.tx.date)}</span></span>
              <span className="tabular-nums">{money(o.left)}</span>
            </label>
          </li>
        ))}
      </ul>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <button className="btn-primary w-full" disabled={!sel.size} onClick={add}>Añadir {money(sum)}</button>
    </div>
  )
}

/**
 * Marcar como pagada. Las líneas que vienen de gastos que te deben se apuntan como devolución
 * (rebajan lo que te debe esa persona y no cuentan como ingreso). El resto, si quieres, como ingreso.
 */
function PayForm({ bill, total, onDone }: { bill: Bill; total: number; onDone: (paid?: Bill) => void }) {
  const { data, run } = useStore()
  const [confirm, confirmUi] = useConfirm()
  const economies = ownEconomiesFirst(data.economies)
  const [date, setDate] = useState(today())
  const [asIncome, setAsIncome] = useState(true)
  const [eco, setEco] = useState(economies[0]?.id ?? '')
  const [err, setErr] = useState('')
  const items = billItems(data.bill_items, bill.id)
  const linked = items.filter((i) => i.tx_id)
  const linkedSum = Math.round(linked.reduce((s, i) => s + Number(i.amount), 0) * 100) / 100
  const rest = Math.round((total - linkedSum) * 100) / 100
  const who = bill.person

  async function save() {
    const ok = await confirm({
      title: '¿Marcar la lista como pagada?',
      message: <>¿Confirmas que {who ? <><b>{who}</b> te ha</> : 'te han'} pagado <b>{money(total)}</b> de «{bill.title}»?</>,
      confirmLabel: 'Sí, pagada',
    })
    if (!ok) return
    let failed = ''
    let paid: Bill | undefined
    await run(async () => {
      try {
        let tx_id: string | null = null
        const amount = Math.round((linkedSum + (asIncome ? rest : 0)) * 100) / 100
        if (eco && amount > 0) {
          const cat = data.categories.find((c) => c.kind === 'income' && !c.archived && c.name.trim().toLowerCase() === 'reembolso')
          const description = (bill.person ? `${bill.title} (${bill.person})` : bill.title).slice(0, 200)
          const [t] = await db.insert('transactions', [
            {
              economy_id: eco, kind: 'income', date, description, category_id: cat?.id ?? null, amount, is_fixed: false, recurring_id: null,
              // solo se envía si hace falta: así funciona aunque la columna aún no exista
              ...(linkedSum > 0 ? { owed_amount: linkedSum, owed_by: who } : {}),
            },
          ])
          tx_id = t.id
          // el pago se asigna a los gastos de la lista (no se reparte solo entre otros pendientes)
          if (linkedSum > 0) {
            const acc = accounts(data.transactions)
            const mine = acc.find((x) => x.key === personKey(who))
            const owedItems = linked.flatMap((l) => {
              const all = acc.flatMap((x) => x.items).filter((it) => it.tx.id === l.tx_id && it.left > 0)
              const it = mine?.items.find((m) => m.tx.id === l.tx_id && m.left > 0) ?? all[0]
              return it ? [{ ...it, left: Math.min(it.left, Number(l.amount)) }] : []
            })
            const { splits } = assignPayment(owedItems, [{ tx: t.id, amount: linkedSum }])
            for (const [id, split] of splits) await db.update('transactions', id, { owed_split: split })
          }
        }
        await db.update('bills', bill.id, { paid_at: date, tx_id })
        paid = { ...bill, paid_at: date, tx_id }
      } catch (e) {
        failed = friendlyDbError(e)
      }
    })
    if (failed) return setErr(failed)
    onDone(paid)
  }

  return (
    <div className="space-y-4">
      {confirmUi}
      <p className="text-center text-3xl font-bold tabular-nums">{money(total)}</p>
      <label className="block">
        <span className="label">Fecha del pago</span>
        <input className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </label>
      {linkedSum > 0 && (
        <p className="rounded-xl bg-sky-50 p-3 text-sm dark:bg-sky-900/30">
          {money(linkedSum)} son gastos que te debían: se apuntan como devolución{who ? ` de ${who}` : ''}. No cuentan como ingreso del mes.
        </p>
      )}
      {rest > 0 && (
        <label className="flex items-center gap-3">
          <input type="checkbox" className="h-5 w-5" checked={asIncome} onChange={(e) => setAsIncome(e.target.checked)} />
          <span>Apuntar {linkedSum > 0 ? `el resto (${money(rest)})` : 'lo cobrado'} como ingreso en Movimientos</span>
        </label>
      )}
      {(linkedSum > 0 || (asIncome && rest > 0)) && economies.length > 1 && (
        <label className="block">
          <span className="label">En la libreta</span>
          <select className="input" value={eco} onChange={(e) => setEco(e.target.value)}>
            {economies.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </label>
      )}
      {asIncome && rest > 0 && <p className="text-xs muted">Se guarda en la categoría Reembolso (si la tienes). Si luego la vuelves a marcar pendiente, se quita.</p>}
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <button className="btn-primary w-full" onClick={save}>Marcar como pagada</button>
    </div>
  )
}
