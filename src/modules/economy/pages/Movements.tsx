import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { money } from '../../../core/format'
import { Empty, PageHeader } from '../../../core/ui'
import { useStore } from '../store'
import { useView } from '../view'
import { EconomyChips, MonthPicker } from '../components/pickers'
import { Fab, TxList } from '../components/TxList'
import { TxForm } from '../components/TxForm'
import type { Kind } from '../types'

export function MovementsPage() {
  const { data } = useStore()
  const { month, economyId } = useView()
  const [kind, setKind] = useState<Kind | 'all'>('all')
  const [cat, setCat] = useState('')
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)

  const list = useMemo(() => {
    const query = q.trim().toLowerCase()
    return data.transactions
      .filter(
        (t) =>
          (query ? true : t.date.startsWith(month)) &&
          (economyId === 'all' || t.economy_id === economyId) &&
          (kind === 'all' || t.kind === kind) &&
          (!cat || t.category_id === cat) &&
          (!query || t.description.toLowerCase().includes(query)),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || a.kind.localeCompare(b.kind))
  }, [data.transactions, month, economyId, kind, cat, q])

  const groups = useMemo(() => {
    const g = new Map<string, typeof list>()
    for (const t of list) {
      if (!g.has(t.date)) g.set(t.date, [])
      g.get(t.date)!.push(t)
    }
    return [...g.entries()]
  }, [list])

  const inc = list.filter((t) => t.kind === 'income').reduce((a, t) => a + t.amount, 0)
  const exp = list.filter((t) => t.kind === 'expense').reduce((a, t) => a + t.amount, 0)
  const cats = data.categories.filter((c) => kind === 'all' || c.kind === kind).sort((a, b) => a.kind.localeCompare(b.kind) || a.sort - b.sort)

  return (
    <div className="space-y-3">
      <PageHeader title="Movimientos" right={!q && <MonthPicker />} />
      <EconomyChips />
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 muted" />
        <input className="input pl-10" placeholder="Buscar en todos los meses…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="flex gap-2">
        <select className="input w-auto" value={kind} onChange={(e) => { setKind(e.target.value as Kind | 'all'); setCat('') }} aria-label="Tipo">
          <option value="all">Todo</option>
          <option value="expense">Gastos</option>
          <option value="income">Ingresos</option>
        </select>
        <select className="input min-w-0 flex-1" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoría">
          <option value="">Todas las categorías</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>{c.icon} {c.name}{kind === 'all' ? (c.kind === 'income' ? ' (ingreso)' : ' (gasto)') : ''}</option>
          ))}
        </select>
      </div>
      <div className="flex justify-between px-1 text-sm">
        <span className="text-emerald-600 dark:text-emerald-400">+{money(inc)}</span>
        <span className="muted">{list.length} movimientos</span>
        <span className="text-rose-600 dark:text-rose-400">−{money(exp)}</span>
      </div>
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
