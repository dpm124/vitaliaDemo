import { useMemo, useState } from 'react'
import { Repeat } from 'lucide-react'
import { money, shortDate } from '../../../core/format'
import { useStore } from '../store'
import { RETURN_STATUS, type Return, type Transaction } from '../types'
import { owedOf } from '../calc'
import { itemsByTx, owesVerb, type OwedItem } from '../owed'
import { TxForm } from './TxForm'

export function TxList({ txs, showEconomy }: { txs: Transaction[]; showEconomy?: boolean }) {
  const { data } = useStore()
  const [edit, setEdit] = useState<Transaction | null>(null)
  const cats = new Map(data.categories.map((c) => [c.id, c]))
  const ecos = new Map(data.economies.map((e) => [e.id, e]))
  // lo que falta por devolver de cada gasto (se calcula con todos los movimientos, no solo los de la lista)
  const owedItems = useMemo(() => itemsByTx(data.transactions), [data.transactions])
  const returns = useMemo(() => new Map(data.returns.filter((r) => r.tx_id).map((r) => [r.tx_id!, r])), [data.returns])
  return (
    <>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {txs.map((t) => {
          const c = t.category_id ? cats.get(t.category_id) : undefined
          const e = ecos.get(t.economy_id)
          const owed = owedOf(t)
          const loan = owed > 0 && owed >= t.amount && t.kind === 'expense'
          const parts = owedItems.get(t.id) ?? []
          const ret = t.kind === 'expense' ? returns.get(t.id) : undefined
          return (
            <li key={t.id}>
              <button className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => setEdit(t)}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg" style={{ background: (c?.color ?? '#94a3b8') + '22' }}>
                  {c?.icon ?? (loan ? '🤝' : t.kind === 'income' ? '➕' : '🏷️')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="truncate">{t.description || c?.name || 'Sin concepto'}</span>
                    {t.is_fixed && <Repeat size={13} className="shrink-0 text-indigo-500" aria-label="Fijo" />}
                    {t.is_debt_payment && <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-px text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Pago de deuda</span>}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs muted">
                    {shortDate(t.date)} · {c?.name ?? (loan ? 'Préstamo' : 'Sin categoría')}
                    {showEconomy && e && (
                      <span className="rounded-full px-1.5 py-px text-[10px] font-semibold text-white" style={{ background: e.color }}>
                        {e.name}
                      </span>
                    )}
                  </span>
                  {owed > 0 && <OwedBadge t={t} owed={owed} parts={parts} />}
                  {ret && <ReturnBadge r={ret} />}
                  {t.notes && <span className="mt-0.5 line-clamp-2 text-xs italic muted">{t.notes}</span>}
                </span>
                <span className={`shrink-0 font-semibold tabular-nums ${t.kind === 'income' ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                  {t.amount === 0 ? '' : t.kind === 'income' ? '+' : '−'}
                  {money(t.amount)}
                  {owed > 0 && owed < t.amount && !ret && <span className="block text-right text-[11px] font-normal muted">tuyo {money(t.amount - owed)}</span>}
                  {ret && <span className="block text-right text-[11px] font-normal muted">cuenta {money(Math.max(t.amount - owed - Number(ret.amount), 0))}</span>}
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

/** Etiqueta de lo que te deben: pendiente (ámbar), pagado (verde) o devolución recibida (azul) */
function OwedBadge({ t, owed, parts }: { t: Transaction; owed: number; parts: OwedItem[] }) {
  const who = t.owed_by?.trim()
  const base = 'mt-0.5 inline-block max-w-full truncate rounded-full px-1.5 py-px text-[10px] font-semibold'
  if (t.kind === 'income')
    return <span className={`${base} bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300`}>↩ Devolución{who ? ` de ${who}` : ''} {money(owed)}</span>
  const pending = parts.filter((p) => p.left > 0)
  if (!pending.length) return <span className={`${base} bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300`}>✓ Ya te lo han pagado</span>
  const left = pending.reduce((a, p) => a + p.left, 0)
  const names = pending.map((p) => p.person.trim()).filter(Boolean)
  return (
    <span className={`${base} bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300`}>
      ⏳ {pending.length === 1 && names[0] ? `${names[0]} te ${owesVerb(names[0])}` : 'Te deben'} {money(left)}
      {pending.length > 1 && names.length ? `: ${names.join(', ')}` : ''}
    </span>
  )
}

/** Etiqueta de devolución: por devolver (ámbar), devuelta esperando el dinero (azul) o reembolsada (verde) */
function ReturnBadge({ r }: { r: Return }) {
  const base = 'mt-0.5 mr-1 inline-block max-w-full truncate rounded-full px-1.5 py-px text-[10px] font-semibold'
  const tone =
    r.status === 'pending' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
    : r.status === 'sent' ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
  const icon = r.status === 'refunded' ? '✓' : '📦'
  return <span className={`${base} ${tone}`}>{icon} {RETURN_STATUS[r.status].short} {money(r.amount)}</span>
}

export function Fab({ onClick, label = 'Añadir movimiento' }: { onClick: () => void; label?: string }) {
  return (
    <button
      onClick={onClick}
      className="no-print fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-5 z-40 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-3xl text-white shadow-lg shadow-indigo-600/30 transition hover:bg-indigo-500 active:scale-95 md:bottom-8"
      aria-label={label}
    >
      +
    </button>
  )
}
