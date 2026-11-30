import { useState } from 'react'
import { Repeat } from 'lucide-react'
import { money, shortDate } from '../../../core/format'
import { useStore } from '../store'
import type { Transaction } from '../types'
import { TxForm } from './TxForm'

export function TxList({ txs, showEconomy }: { txs: Transaction[]; showEconomy?: boolean }) {
  const { data } = useStore()
  const [edit, setEdit] = useState<Transaction | null>(null)
  const cats = new Map(data.categories.map((c) => [c.id, c]))
  const ecos = new Map(data.economies.map((e) => [e.id, e]))
  return (
    <>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {txs.map((t) => {
          const c = t.category_id ? cats.get(t.category_id) : undefined
          const e = ecos.get(t.economy_id)
          return (
            <li key={t.id}>
              <button className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => setEdit(t)}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg" style={{ background: (c?.color ?? '#94a3b8') + '22' }}>
                  {c?.icon ?? (t.kind === 'income' ? '➕' : '🏷️')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="truncate">{t.description || c?.name || 'Sin concepto'}</span>
                    {t.is_fixed && <Repeat size={13} className="shrink-0 text-indigo-500" aria-label="Fijo" />}
                    {t.is_debt_payment && <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-px text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Pago de deuda</span>}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs muted">
                    {shortDate(t.date)} · {c?.name ?? 'Sin categoría'}
                    {showEconomy && e && (
                      <span className="rounded-full px-1.5 py-px text-[10px] font-semibold text-white" style={{ background: e.color }}>
                        {e.name}
                      </span>
                    )}
                  </span>
                </span>
                <span className={`shrink-0 font-semibold tabular-nums ${t.kind === 'income' ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                  {t.amount === 0 ? '' : t.kind === 'income' ? '+' : '−'}
                  {money(t.amount)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <TxForm open={!!edit} onClose={() => setEdit(null)} tx={edit} />
    </>
  )
}

export function Fab({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="no-print fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-5 z-40 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-3xl text-white shadow-lg shadow-indigo-600/30 transition hover:bg-indigo-500 active:scale-95 md:bottom-8"
      aria-label="Añadir movimiento"
    >
      +
    </button>
  )
}
