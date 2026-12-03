import { useMemo, useState } from 'react'
import { db } from '../db'
import { useStore } from '../store'
import { useView } from '../view'
import { money, parseAmount, thisMonth, today } from '../../../core/format'
import { COLORS, type Kind, type OwedShare, type PaidBy, type Transaction } from '../types'
import { DeleteButton, Sheet, Switch } from '../../../core/ui'
import { friendlyDbError, knownPeople, owedKind, sharesOf, type OwedKind } from '../owed'
import { PackageOpen } from 'lucide-react'
import { ReturnSheet } from './ReturnForm'
import { RETURN_STATUS } from '../types'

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
  const [notes, setNotes] = useState(tx?.notes ?? '')
  const ecoObj = data.economies.find((e) => e.id === eco)
  const canDebt = kind === 'income' && !!ecoObj?.settlement
  const [err, setErr] = useState('')
  // lo que te deben: solo en gastos de las categorías Préstamo (una persona) y Regalo (varias)
  const people = useMemo(() => knownPeople(data.transactions, data.bills), [data.transactions, data.bills])
  const [shares, setShares] = useState<ShareRow[]>(() =>
    (tx ? sharesOf(tx) : []).map((x) => ({ person: x.person, amount: String(x.amount).replace('.', ','), paid_at: x.paid_at, paid_by: x.paid_by })),
  )
  const total = parseAmount(amount)
  const [newCat, setNewCat] = useState<{ name: string; icon: string } | null>(null)
  // devolución a una tienda de este gasto (si la tiene)
  const ret = tx ? data.returns.find((r) => r.tx_id === tx.id) : undefined
  const [returning, setReturning] = useState(false)

  async function addCategory() {
    const name = newCat?.name.trim()
    if (!name) return
    let id: string | null = null
    await run(async () => {
      const sameKind = data.categories.filter((c) => c.kind === kind).length
      const [created] = await db.insert('categories', [
        { name, icon: newCat?.icon.trim() || '🏷️', color: COLORS[sameKind % COLORS.length], kind, sort: data.categories.length, archived: false },
      ])
      id = created?.id ?? null
    })
    if (id) setCat(id)
    setNewCat(null)
  }

  const cats = useMemo(
    () => data.categories.filter((c) => c.kind === kind && (!c.archived || c.id === cat)).sort((a, b) => a.sort - b.sort),
    [data.categories, kind, cat],
  )

  const catObj = data.categories.find((c) => c.id === cat)
  const mode = kind === 'expense' ? owedKind(catObj) : null
  const rows = mode === 'loan' ? [{ ...(shares[0] ?? { person: '', amount: '', paid_at: null }), amount: amount }] : mode === 'gift' ? shares : []
  const othersSum = rows.reduce((a, r) => a + (parseAmount(r.amount) || 0), 0)
  const txWasOwed = (Number(tx?.owed_amount) || 0) > 0 || !!tx?.owed_split?.length

  async function save() {
    const n = parseAmount(amount)
    if (!Number.isFinite(n) || n < 0 || n > 1e9) return setErr('Escribe una cantidad válida')
    if (!eco) return setErr('Elige una economía')
    const isDebt = canDebt && debt
    const split: OwedShare[] = []
    for (const r of rows) {
      const v = Math.round((mode === 'loan' ? n : parseAmount(r.amount)) * 100) / 100
      if (mode === 'gift' && !r.person.trim() && !r.amount.trim()) continue
      if (mode === 'gift' && !r.person.trim()) return setErr('Escribe el nombre de cada persona')
      if (!Number.isFinite(v) || v <= 0) return setErr(`Escribe cuánto te debe ${r.person.trim() || 'cada persona'}`)
      split.push({ person: r.person.trim().slice(0, 60), amount: v, paid_at: r.paid_at, ...(r.paid_by?.length ? { paid_by: r.paid_by } : {}) })
    }
    const owed = Math.round(split.reduce((a, x) => a + x.amount, 0) * 100) / 100
    if (owed > n + 0.001) return setErr('Lo que te deben no puede ser más que el total del regalo')
    const row = {
      economy_id: eco, kind, date, description: desc.trim(), category_id: cat, amount: n,
      // solo se envía cuando hace falta: así funciona aunque la columna aún no exista en la base de datos
      ...(isDebt || tx?.is_debt_payment ? { is_debt_payment: isDebt } : {}),
      // igual con la nota: solo se envía si hay algo escrito o si ya tenía una
      ...(notes.trim() || tx?.notes ? { notes: notes.trim() } : {}),
      // y con lo que te deben (en los ingresos que son devoluciones no se toca)
      ...(kind === 'expense' && (owed > 0 || txWasOwed) ? { owed_amount: owed, owed_split: split, owed_by: '' } : {}),
    }
    let failed = ''
    await run(async () => {
      try {
        if (tx) {
          await db.update('transactions', tx.id, row)
        } else if (repeat && !isDebt && !mode) {
          const day = Math.min(28, Number(date.slice(8, 10)))
          // el movimiento fijo se genera solo este mes y los siguientes
          // la tabla de fijos no tiene fecha (usa día y mes de inicio): no se envía `date`
          await db.insert('recurring', [
            { economy_id: eco, kind, description: row.description, category_id: cat, amount: n, day, start_month: date.slice(0, 7), end_month: null, last_month: null, active: true },
          ])
        } else {
          await db.insert('transactions', [{ ...row, is_fixed: false, recurring_id: null }])
        }
      } catch (e) {
        failed = friendlyDbError(e)
      }
    })
    if (failed) return setErr(failed)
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
              setNewCat(null)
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
          {!newCat && (
            <button
              onClick={() => setNewCat({ name: '', icon: '🏷️' })}
              className="flex flex-col items-center gap-1 rounded-xl border-2 border-dashed border-slate-200 p-2 text-xs font-medium muted transition hover:border-slate-300 dark:border-slate-700"
            >
              <span className="text-xl">＋</span>
              <span className="line-clamp-1">Nueva</span>
            </button>
          )}
        </div>
        {newCat && (
          <div className="mt-2 flex items-end gap-2 rounded-xl bg-slate-100 p-2 dark:bg-slate-800">
            <div className="w-14">
              <label className="label" htmlFor="ncicon">Icono</label>
              <input id="ncicon" className="input text-center text-xl" maxLength={4} value={newCat.icon} onChange={(e) => setNewCat({ ...newCat, icon: e.target.value })} />
            </div>
            <div className="min-w-0 flex-1">
              <label className="label" htmlFor="ncname">{kind === 'expense' ? 'Nueva categoría de gasto' : 'Nueva categoría de ingreso'}</label>
              <input
                id="ncname"
                autoFocus
                maxLength={60}
                className="input"
                placeholder="Ej.: Mascotas"
                value={newCat.name}
                onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && addCategory()}
              />
            </div>
            <button className="btn-primary px-3" onClick={addCategory} disabled={!newCat.name.trim()}>Añadir</button>
            <button className="px-2 py-2 text-sm muted" onClick={() => setNewCat(null)} aria-label="Cancelar">✕</button>
          </div>
        )}
      </div>

      <div>
        <label className="label" htmlFor="desc">Concepto</label>
        <input id="desc" maxLength={200} className="input" placeholder="Ej.: Mercadona" value={desc} onChange={(e) => setDesc(e.target.value)} />
      </div>

      {!(repeat && !tx) && (
        <div>
          <label className="label" htmlFor="notes">Nota (opcional)</label>
          <textarea
            id="notes"
            rows={2}
            maxLength={500}
            className="input resize-y"
            placeholder="Detalles que quieras recordar"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      )}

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

      {mode && (
        <OwedBox mode={mode} total={total} rows={mode === 'loan' ? rows : shares} people={people}
          onChange={(r) => setShares(mode === 'loan' ? [{ ...r[0], amount: '' }] : r)} othersSum={othersSum} />
      )}
      {kind === 'income' && (Number(tx?.owed_amount) || 0) > 0 && (
        <p className="rounded-xl bg-sky-50 p-3 text-sm dark:bg-sky-900/30">
          Es una devolución{tx?.owed_by ? ` de ${tx.owed_by}` : ''}: no cuenta como ingreso del mes, solo rebaja lo que te debe. Si la borras, vuelve a deberlo.
        </p>
      )}

      {canDebt && (
        <label className="flex items-center gap-3 rounded-xl bg-emerald-50 p-3 text-sm dark:bg-emerald-900/30">
          <input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={debt} onChange={(e) => setDebt(e.target.checked)} />
          <span>
            <b>Es el pago de lo que me debían</b> de meses anteriores. No cuenta como ingreso de este mes, solo rebaja la deuda con {ecoObj?.settlement_label || 'quien la paga'}.
          </span>
        </label>
      )}
      {!tx && !(canDebt && debt) && !mode && (
        <label className="flex items-center gap-3 rounded-xl bg-slate-100 p-3 text-sm dark:bg-slate-800">
          <input type="checkbox" className="h-5 w-5 accent-indigo-600" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
          <span>
            <b>Fijo:</b> repetir todos los meses
          </span>
        </label>
      )}
      {tx && tx.kind === 'expense' && kind === 'expense' && !data.returnsMissing && (
        <button
          type="button"
          onClick={() => setReturning(true)}
          className="flex w-full items-center gap-3 rounded-xl bg-sky-50 p-3 text-left text-sm ring-1 ring-sky-200 dark:bg-sky-900/20 dark:ring-sky-800"
        >
          <PackageOpen size={20} className="shrink-0 text-sky-600 dark:text-sky-400" />
          <span className="min-w-0 flex-1">
            {ret ? (
              <>
                <b>Devolución: {RETURN_STATUS[ret.status].label.toLowerCase()}</b>
                <span className="block text-xs muted">Te devuelven {money(ret.amount)}{ret.store ? ` (${ret.store})` : ''}. Ya no cuenta como gasto.</span>
              </>
            ) : (
              <>
                <b>Lo voy a devolver</b>
                <span className="block text-xs muted">Deja de contar como gasto y lo ves en Devoluciones hasta que te reembolsen.</span>
              </>
            )}
          </span>
        </button>
      )}
      {tx && <ReturnSheet open={returning} onClose={() => setReturning(false)} ret={ret ?? null} tx={ret ? null : tx} />}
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

interface ShareRow {
  person: string
  /** texto tal como se escribe (con coma) */
  amount: string
  paid_at: string | null
  /** pagos asignados a esta parte (se conservan al editar) */
  paid_by?: PaidBy[]
}

const fmt = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')

/** Préstamo: a quién y si ya te lo ha devuelto. Regalo: entre quién se reparte, cuánto pone cada uno y quién ha pagado */
function OwedBox({ mode, total, rows, people, othersSum, onChange }: {
  mode: OwedKind; total: number; rows: ShareRow[]; people: string[]; othersSum: number; onChange: (r: ShareRow[]) => void
}) {
  const list = rows.length ? rows : [{ person: '', amount: '', paid_at: null }]
  const set = (i: number, patch: Partial<ShareRow>) => onChange(list.map((r, k) => (k === i ? { ...r, ...patch } : r)))
  const mine = total - othersSum
  /** reparte a partes iguales entre las personas de la lista y tú */
  const split = () => onChange(list.map((r) => ({ ...r, amount: total > 0 ? fmt(total / (list.length + 1)) : '' })))
  const paidBox = (r: ShareRow, i: number) => (
    <Switch
      checked={!!r.paid_at}
      onChange={(v) => set(i, { paid_at: v ? r.paid_at || today() : null })}
      label={mode === 'loan' ? 'Pagado' : `${r.person.trim() || 'Esta persona'} ha pagado`}
      offLabel={mode === 'loan' ? 'Pendiente' : `${r.person.trim() || 'Esta persona'} no ha pagado`}
      showLabel={mode === 'loan'}
    />
  )
  return (
    <div className="space-y-3 rounded-xl bg-amber-50 p-3 text-sm ring-1 ring-amber-200 dark:bg-amber-900/20 dark:ring-amber-800">
      <datalist id="owed-people">{people.map((p) => <option key={p} value={p} />)}</datalist>
      {mode === 'loan' ? (
        <>
          <span className="label">¿A quién se lo has prestado?</span>
          <div className="flex items-center gap-3">
            <input list="owed-people" maxLength={60} className="input min-w-0 flex-1" placeholder="Ej.: Marta" value={list[0].person} onChange={(e) => set(0, { person: e.target.value })} />
            {paidBox(list[0], 0)}
          </div>
          <p className="text-xs muted">No cuenta como gasto tuyo. Si te lo paga con un Bizum de varias cosas, apúntalo en Cobros.</p>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <span className="label mb-0">¿Entre quién lo pagáis?</span>
            <button className="text-xs font-semibold text-amber-700 dark:text-amber-300" onClick={split} disabled={!(total > 0)}>Repartir a partes iguales</button>
          </div>
          <div className="flex justify-end pr-9 text-[11px] font-semibold muted" aria-hidden>¿Ha pagado?</div>
          {list.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <input list="owed-people" maxLength={60} className="input min-w-0 flex-1" placeholder="Nombre" value={r.person} onChange={(e) => set(i, { person: e.target.value })} />
              <input inputMode="decimal" className="input w-20 text-right tabular-nums" placeholder="0,00" aria-label="Cuánto pone" value={r.amount} onChange={(e) => set(i, { amount: e.target.value })} />
              {paidBox(r, i)}
              <button className="px-1 muted" aria-label="Quitar persona" onClick={() => onChange(list.filter((_, k) => k !== i))}>✕</button>
            </div>
          ))}
          <button className="text-sm font-semibold text-amber-700 dark:text-amber-300" onClick={() => onChange([...list, { person: '', amount: '', paid_at: null }])}>＋ Añadir persona</button>
          {total > 0 && (
            <p className={`text-xs ${mine < -0.001 ? 'text-rose-600' : ''}`}>
              Te deben <b>{money(othersSum)}</b> · tu parte <b>{money(Math.max(mine, 0))}</b> (solo esto cuenta como gasto)
            </p>
          )}
        </>
      )}
    </div>
  )
}
