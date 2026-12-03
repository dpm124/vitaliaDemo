import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import { money } from '../../../core/format'
import { Empty, PageHeader, StickyBar } from '../../../core/ui'
import { useStore } from '../store'
import { useView } from '../view'
import { EconomyChips, MonthPicker } from '../components/pickers'
import { Fab, TxList } from '../components/TxList'
import { TxForm } from '../components/TxForm'
import type { Kind } from '../types'
import { ownAmount } from '../calc'
import { leftByTx } from '../owed'
import { realTxs } from '../returns'

export function MovementsPage() {
  const { data, ledger } = useStore()
  // gastos con su devolución (si la tienen), para que los totales cuadren con el resumen del mes
  const txs = useMemo(() => realTxs(ledger), [ledger])
  const { month, economyId } = useView()
  const [kind, setKind] = useState<Kind | 'all' | 'owed'>('all')
  const [cat, setCat] = useState('')
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)

  const left = useMemo(() => leftByTx(data.transactions), [data.transactions])
  const list = useMemo(() => {
    const query = q.trim().toLowerCase()
    // "Me deben" enseña los gastos pendientes de devolver de todos los meses
    const owed = kind === 'owed'
    return txs
      .filter(
        (t) =>
          (query || owed ? true : t.date.startsWith(month)) &&
          (economyId === 'all' || t.economy_id === economyId) &&
          (kind === 'all' || (owed ? (left.get(t.id) ?? 0) > 0 : t.kind === kind)) &&
          (!cat || t.category_id === cat) &&
          (!query || t.description.toLowerCase().includes(query) || !!t.notes?.toLowerCase().includes(query)),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || a.kind.localeCompare(b.kind))
  }, [txs, month, economyId, kind, cat, q, left])

  const groups = useMemo(() => {
    const g = new Map<string, typeof list>()
    for (const t of list) {
      if (!g.has(t.date)) g.set(t.date, [])
      g.get(t.date)!.push(t)
    }
    return [...g.entries()]
  }, [list])

  // como en el resumen del mes: lo que es de otra persona no suma
  const inc = list.filter((t) => t.kind === 'income' && !t.is_debt_payment).reduce((a, t) => a + ownAmount(t), 0)
  const exp = list.filter((t) => t.kind === 'expense').reduce((a, t) => a + ownAmount(t), 0)
  const owedSum = list.reduce((a, t) => a + (left.get(t.id) ?? 0), 0)
  // devoluciones sueltas (sin gasto) de este mes: restan de los gastos como en el resumen
  const loose = kind === 'all' || kind === 'expense'
    ? ledger.filter((t) => t.ret && !t.ret.tx_id && !q.trim() && !cat && t.date.startsWith(month) && (economyId === 'all' || t.economy_id === economyId))
    : []
  const looseSum = loose.reduce((a, t) => a + (Number(t.ret?.amount) || 0), 0)
  const cats = data.categories.filter((c) => kind === 'all' || kind === 'owed' || c.kind === kind).sort((a, b) => a.kind.localeCompare(b.kind) || a.sort - b.sort)

  // al buscar o mirar lo que me deben se ven todos los meses: el mes no aplica
  const showMonth = !q && kind !== 'owed'

  return (
    <div className="space-y-3">
      <PageHeader title="Movimientos" right={showMonth && <div className="md:hidden"><MonthPicker /></div>} />
      {/* En el ordenador esta barra se queda fija arriba al bajar por la lista */}
      <StickyBar className="space-y-2">
        <div className="flex items-center gap-3">
          {showMonth && <div className="hidden shrink-0 md:block"><MonthPicker /></div>}
          <div className="min-w-0 flex-1 md:[&>div]:mx-0 md:[&>div]:px-0"><EconomyChips /></div>
        </div>
        <div className="flex flex-col gap-2 md:flex-row">
          <div className="relative md:flex-1">
            <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 muted" />
            <input className="input pl-10" placeholder="Buscar en todos los meses…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <select className="input w-auto" value={kind} onChange={(e) => { setKind(e.target.value as Kind | 'all' | 'owed'); setCat('') }} aria-label="Tipo">
              <option value="all">Todo</option>
              <option value="expense">Gastos</option>
              <option value="income">Ingresos</option>
              <option value="owed">Me deben</option>
            </select>
            <select className="input min-w-0 flex-1 md:w-56 md:flex-none" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoría">
              <option value="">Todas las categorías</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>{c.icon} {c.name}{kind === 'all' ? (c.kind === 'income' ? ' (ingreso)' : ' (gasto)') : ''}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-between px-1 text-sm">
          {kind === 'owed' ? (
            <>
              <span className="muted">{list.length} pendientes de devolver</span>
              <span className="font-semibold text-amber-600 dark:text-amber-400">{money(owedSum)}</span>
            </>
          ) : (
            <>
              <span className="text-emerald-600 dark:text-emerald-400">+{money(inc)}</span>
              <span className="muted">{list.length} movimientos</span>
              <span className="text-rose-600 dark:text-rose-400">−{money(exp - looseSum)}</span>
            </>
          )}
        </div>
        {looseSum > 0 && (
          <Link to="/economia/devoluciones" className="block px-1 text-xs muted">
            Los gastos ya descuentan {money(looseSum)} de {loose.length === 1 ? 'una devolución suelta' : `${loose.length} devoluciones sueltas`} de este mes. Ver devoluciones
          </Link>
        )}
      </StickyBar>
      {groups.length === 0 ? (
        <Empty>No hay movimientos con estos filtros.</Empty>
      ) : (
        groups.map(([date, txs]) => (
          <div key={date} className="card py-2">
            <div className="pt-1 text-xs font-semibold uppercase tracking-wide muted">
              {new Date(date + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', ...(q ? { year: 'numeric' } : {}) })}
            </div>
            <TxList txs={txs} showEconomy={economyId === 'all'} />
          </div>
        ))
      )}
      <Fab onClick={() => setAdding(true)} />
      <TxForm open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}
