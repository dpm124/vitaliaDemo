import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, HandCoins, ListPlus } from 'lucide-react'
import { money, parseAmount, shortDate, today } from '../../../core/format'
import { Sheet, Switch, useConfirm, useUndo } from '../../../core/ui'
import { db } from '../db'
import { useStore } from '../store'
import { assignPayment, friendlyDbError, withPaid, type OwedItem, type PersonAccount } from '../owed'
import { TxForm } from '../components/TxForm'
import type { Transaction } from '../types'
import { ownEconomiesFirst } from '../calc'

/** Una tarjeta por persona: cuánto te debe, qué gastos siguen pendientes y sus devoluciones */
export function PeopleCards({ accounts }: { accounts: PersonAccount[] }) {
  const [paying, setPaying] = useState<PersonAccount | null>(null)
  const [edit, setEdit] = useState<Transaction | null>(null)
  // aviso con Deshacer tras marcar algo como pagado o apuntar un pago
  const [notify, undoUi] = useUndo()
  const open = accounts.filter((a) => Math.abs(a.balance) >= 0.005)
  if (!open.length) return undoUi
  return (
    <div className="card py-2">
      <div className="pt-1 text-xs font-semibold uppercase tracking-wide muted">Quién te debe</div>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {open.map((a) => (
          <PersonRow key={a.key} a={a} onPay={() => setPaying(a)} onEdit={setEdit} notify={notify} />
        ))}
      </ul>
      <Sheet open={!!paying} onClose={() => setPaying(null)} title={paying?.person ? `${paying.person} te ha pagado` : 'Te han pagado'}>
        {paying && <PayPersonForm a={paying} onDone={() => setPaying(null)} notify={notify} />}
      </Sheet>
      <TxForm open={!!edit} onClose={() => setEdit(null)} tx={edit} />
      {undoUi}
    </div>
  )
}

type Notify = (text: string, undo: () => unknown) => void

function PersonRow({ a, onPay, onEdit, notify }: { a: PersonAccount; onPay: () => void; onEdit: (t: Transaction) => void; notify: Notify }) {
  const { data, run } = useStore()
  const [confirm, confirmUi] = useConfirm()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const pending = a.items.filter((i) => i.left > 0).reverse()
  const name = a.person || 'Sin nombre'

  /** Marca a mano esta parte como pagada (p. ej. te lo dio en efectivo justo por esto) */
  async function markPaid(i: OwedItem) {
    const who = i.person.trim() || 'Esta persona'
    const ok = await confirm({
      title: '¿Marcar como pagado?',
      message: <>¿Confirmas que <b>{who}</b> te ha pagado <b>{money(i.left)}</b> de «{i.tx.description || 'Gasto'}»?</>,
      confirmLabel: 'Sí, me lo ha pagado',
    })
    if (!ok) return
    const before = i.tx.owed_split ?? []
    await run(() => db.update('transactions', i.tx.id, { owed_split: withPaid(i.tx, i.index, today()) }))
    notify(`${who}: ${money(i.left)} marcado como pagado`, () => run(() => db.update('transactions', i.tx.id, { owed_split: before })))
  }

  /** Crea una lista de cobro con lo pendiente de esta persona, para mandársela */
  async function makeBill() {
    let id = ''
    await run(async () => {
      const [b] = await db.insert('bills', [{ title: `Lo que me debes`, person: a.person, note: '', date: today(), paid_at: null, tx_id: null }])
      id = b.id
      await db.insert(
        'bill_items',
        [...pending].reverse().map((i, k) => ({ bill_id: b.id, description: (i.tx.description || 'Gasto').slice(0, 200), amount: i.left, date: i.tx.date, link: '', sort: k, tx_id: i.tx.id })),
      )
    })
    if (id) nav(`/economia/cobros/${id}`)
  }

  return (
    <li className="py-3">
      {confirmUi}
      <button className="flex w-full items-center gap-3 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
          {a.person ? a.person.charAt(0).toUpperCase() : '?'}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{name}</span>
          <span className="block truncate text-xs muted">
            {a.balance > 0
              ? `${pending.length === 1 ? '1 cosa pendiente' : `${pending.length} cosas pendientes`}${a.credit > 0 ? ` · ${money(a.credit)} a su favor` : ''}`
              : `Tiene ${money(a.credit)} a su favor`}
          </span>
        </span>
        <span className={`font-bold tabular-nums ${a.balance > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-sky-600 dark:text-sky-400'}`}>{money(Math.abs(a.balance))}</span>
        <ChevronDown size={18} className={`muted transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mt-2 space-y-2 pl-13">
          {pending.length > 0 && (
            <ul className="space-y-1 text-sm">
              {pending.map((i) => (
                <li key={`${i.tx.id}-${i.index}`} className="flex items-center gap-2">
                  <button className="flex min-w-0 flex-1 items-baseline gap-2 text-left" onClick={() => onEdit(i.tx)}>
                    <span className="min-w-0 flex-1 truncate">{i.tx.description || 'Gasto'} <span className="text-xs muted">· {shortDate(i.tx.date)}</span></span>
                    <span className="tabular-nums">{money(i.left)}{i.left < i.owed && <span className="text-xs muted"> faltan de {money(i.owed)}</span>}</span>
                  </button>
                  <Switch checked={false} onChange={() => markPaid(i)} label="Pagado" offLabel="Pendiente" />
                </li>
              ))}
            </ul>
          )}
          {a.payments.length > 0 && (
            <p className="text-xs muted">
              Devoluciones: {a.payments.slice(-3).reverse().map((p) => `${money(p.amount)} el ${shortDate(p.date)}`).join(', ')}
              {a.payments.length > 3 ? '…' : ''}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary py-2 text-sm" onClick={onPay}><HandCoins size={16} /> Me ha pagado</button>
            {pending.length > 0 && !data.billsMissing && (
              <button className="btn-ghost py-2 text-sm" onClick={makeBill}><ListPlus size={16} /> Hacer lista para mandársela</button>
            )}
          </div>
        </div>
      )}
    </li>
  )
}

/**
 * Apunta un pago (Bizum, efectivo…) y a qué gastos corresponde. Tú eliges los gastos; la app suma
 * y comprueba que cuadra. Si no cuadra: uno queda a medias, lo que sobra queda a su favor o ajustas el importe.
 * No cuenta como ingreso del mes.
 */
function PayPersonForm({ a, onDone, notify }: { a: PersonAccount; onDone: () => void; notify: Notify }) {
  const { data, run } = useStore()
  const [confirm, confirmUi] = useConfirm()
  const economies = ownEconomiesFirst(data.economies)
  const pending = a.items.filter((i) => i.left > 0)
  const keyOf = (i: OwedItem) => `${i.tx.id}-${i.index}`
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [how, setHow] = useState('Bizum')
  const [eco, setEco] = useState(economies[0]?.id ?? '')
  const [sel, setSel] = useState<string[]>([])
  const [half, setHalf] = useState<string | null>(null)
  const [useCredit, setUseCredit] = useState(a.credit > 0)
  const [err, setErr] = useState('')

  const n = Math.round((parseAmount(amount) || 0) * 100) / 100
  const credit = useCredit ? a.credit : 0
  const avail = r2(n + credit)
  const chosen = sel.map((k) => pending.find((i) => keyOf(i) === k)!).filter(Boolean)
  const sum = r2(chosen.reduce((s, i) => s + i.left, 0))
  const diff = r2(avail - sum)
  const partial = diff < 0 ? chosen.find((i) => keyOf(i) === half) ?? chosen[chosen.length - 1] : undefined
  const toggle = (i: OwedItem) => {
    const k = keyOf(i)
    setSel(sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k])
    setErr('')
  }
  /** pone como importe justo lo que suman los gastos elegidos */
  const adjust = () => setAmount(String(Math.max(r2(sum - credit), 0)).replace('.', ','))

  async function save() {
    if (!Number.isFinite(n) || n < 0 || n > 1e9) return setErr('Escribe cuánto te ha pagado')
    if (n === 0 && !(credit > 0 && chosen.length)) return setErr('Escribe cuánto te ha pagado')
    if (!eco) return setErr('Elige una libreta')
    if (partial && r2(sum - partial.left) >= avail) return setErr('Con ese importe no llega ni para los demás gastos elegidos. Quita alguno o ajusta el importe.')
    const who = a.person || 'Esta persona'
    const full = chosen.filter((i) => i !== partial)
    const partPaid = partial ? r2(avail - (sum - partial.left)) : 0
    const extra = diff > 0 ? diff : 0
    const name = (i: OwedItem) => `${i.tx.description || 'Gasto'} (${money(i.left)})`
    const ok = await confirm({
      title: '¿Apuntar el pago?',
      message: (
        <div className="space-y-2">
          <p>
            ¿Confirmas que <b>{who}</b> te ha pagado <b>{money(n)}</b>{how.trim() ? <> por {how.trim()}</> : null} el {shortDate(date)}
            {credit > 0 && chosen.length ? <>, usando además {money(credit)} que tenía a su favor</> : null}?
          </p>
          {full.length > 0 && <p>Quedan pagados: {full.map(name).join(', ')}.</p>}
          {partial && <p>A medias: {partial.tx.description || 'Gasto'}, paga {money(partPaid)} y faltan {money(r2(partial.left - partPaid))}.</p>}
          {extra > 0 && <p>Sobran {money(extra)}: quedan a su favor.</p>}
          {!chosen.length && <p>No lo asignas a ningún gasto: queda todo a su favor.</p>}
        </div>
      ),
      confirmLabel: 'Sí, apuntar',
    })
    if (!ok) return
    const cat = data.categories.find((c) => c.kind === 'income' && !c.archived && c.name.trim().toLowerCase() === 'reembolso')
    const description = [how.trim(), a.person && `de ${a.person}`].filter(Boolean).join(' ').slice(0, 200) || 'Devolución'
    let failed = ''
    let made = ''
    const before = new Map<string, Transaction>()
    await run(async () => {
      try {
        if (n > 0) {
          ;[{ id: made }] = await db.insert('transactions', [
            { economy_id: eco, kind: 'income', date, description, category_id: cat?.id ?? null, amount: n, is_fixed: false, recurring_id: null, owed_amount: n, owed_by: a.person },
          ])
        }
        // primero el dinero que ya tenía a su favor, después el pago nuevo; el gasto a medias va el último
        const sources = [...(credit > 0 ? a.unassigned.map((p) => ({ tx: p.tx.id, amount: p.free })) : []), ...(made ? [{ tx: made, amount: n }] : [])]
        const { splits } = assignPayment(partial ? [...full, partial] : full, sources)
        for (const [id, split] of splits) {
          const t = data.transactions.find((x) => x.id === id)
          if (t) before.set(id, t)
          await db.update('transactions', id, { owed_split: split })
        }
      } catch (e) {
        failed = friendlyDbError(e)
      }
    })
    if (failed) return setErr(failed)
    onDone()
    notify(`Pago de ${who} apuntado: ${money(n)}`, () =>
      run(async () => {
        for (const [id, t] of before) await db.update('transactions', id, { owed_split: t.owed_split ?? [] })
        if (made) await db.remove('transactions', made)
      }),
    )
  }

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save() }}>
      {confirmUi}
      <label className="block">
        <span className="label">Cuánto te ha pagado (€)</span>
        <input className="input text-2xl font-bold tabular-nums" inputMode="decimal" placeholder="0,00" autoFocus value={amount} onChange={(e) => { setAmount(e.target.value); setErr('') }} />
      </label>

      {pending.length > 0 && (
        <div>
          <span className="label">¿Qué te ha pagado? Elige los gastos</span>
          <ul className="space-y-1.5">
            {pending.map((i) => {
              const on = sel.includes(keyOf(i))
              return (
                <li key={keyOf(i)}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => toggle(i)}
                    className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm ring-1 transition ${on ? 'bg-indigo-50 ring-2 ring-indigo-500 dark:bg-indigo-950/50' : 'ring-slate-200 dark:ring-slate-700'}`}
                  >
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-xs font-bold ${on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 dark:border-slate-600'}`}>
                      {on ? sel.indexOf(keyOf(i)) + 1 : ''}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{i.tx.description || 'Gasto'}</span>
                      <span className="block text-xs muted">{shortDate(i.tx.date)}{i.covered > 0 ? ` · ya pagado ${money(i.covered)} de ${money(i.owed)}` : ''}</span>
                    </span>
                    <span className="font-semibold tabular-nums">{money(i.left)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {a.credit > 0 && (
        <Switch checked={useCredit} onChange={setUseCredit} label={`Usar también lo que tiene a su favor (${money(a.credit)})`} offLabel={`No usar lo que tiene a su favor (${money(a.credit)})`} />
      )}

      {(n > 0 || chosen.length > 0) && (
        <div className={`rounded-xl p-3 text-sm ${Math.abs(diff) < 0.005 ? 'bg-emerald-50 dark:bg-emerald-900/30' : 'bg-amber-50 dark:bg-amber-900/20'}`}>
          <div className="flex justify-between"><span>Gastos elegidos</span><b className="tabular-nums">{money(sum)}</b></div>
          <div className="flex justify-between"><span>Pago{credit > 0 ? ' + a su favor' : ''}</span><b className="tabular-nums">{money(avail)}</b></div>
          {Math.abs(diff) < 0.005 ? (
            <p className="mt-2 font-semibold text-emerald-700 dark:text-emerald-300">Cuadra.</p>
          ) : diff < 0 ? (
            <div className="mt-2 space-y-2">
              <p className="font-semibold text-amber-800 dark:text-amber-300">Faltan {money(-diff)}. ¿Qué hago?</p>
              {chosen.length > 0 && (
                <label className="block">
                  <span className="text-xs">Queda a medias (el resto sigue pendiente):</span>
                  <select className="input mt-1" value={partial ? keyOf(partial) : ''} onChange={(e) => setHalf(e.target.value)}>
                    {chosen.map((i) => <option key={keyOf(i)} value={keyOf(i)}>{i.tx.description || 'Gasto'} ({money(i.left)})</option>)}
                  </select>
                </label>
              )}
              <button type="button" className="btn-ghost w-full py-2 text-sm" onClick={adjust}>O cambiar el importe a {money(Math.max(r2(sum - credit), 0))}</button>
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              <p className="font-semibold text-amber-800 dark:text-amber-300">Sobran {money(diff)}. Si lo dejas así, quedan a su favor y los podrás usar en otro pago.</p>
              {chosen.length > 0 && <button type="button" className="btn-ghost w-full py-2 text-sm" onClick={adjust}>O cambiar el importe a {money(Math.max(r2(sum - credit), 0))}</button>}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">Fecha</span>
          <input className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        <label className="block">
          <span className="label">Cómo</span>
          <input className="input" maxLength={40} list="pay-how" value={how} onChange={(e) => setHow(e.target.value)} />
          <datalist id="pay-how"><option value="Bizum" /><option value="Efectivo" /><option value="Transferencia" /></datalist>
        </label>
      </div>
      {economies.length > 1 && (
        <label className="block">
          <span className="label">Dónde te ha entrado</span>
          <select className="input" value={eco} onChange={(e) => setEco(e.target.value)}>
            {economies.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </label>
      )}
      <p className="text-xs muted">No cuenta como ingreso del mes: solo rebaja lo que te debe.</p>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <button className="btn-primary w-full" type="submit">Apuntar pago</button>
    </form>
  )
}

const r2 = (n: number) => Math.round(n * 100) / 100
