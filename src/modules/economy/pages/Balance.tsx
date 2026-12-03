import { useMemo, useState } from 'react'
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addMonths, money, monthName, monthRange, monthShort, thisMonth } from '../../../core/format'
import { Empty, Progress, Stat, StickyBar } from '../../../core/ui'
import { wealthHistory } from '../calc'
import { goalsInRange, normalizeRange, PERIODS, periodOf, rangeLabel, shiftRange, summarizeRange, type PeriodKind, type Range } from '../period'
import { useStore } from '../store'
import { remember, remembered } from '../remember'
import { useView } from '../view'
import { EconomyChips } from '../components/pickers'

function initialKind(): PeriodKind {
  const k = remembered('balance-period', 'quarter')
  return k === 'custom' || PERIODS.some((p) => p.kind === k) ? (k as PeriodKind) : 'quarter'
}
function initialRange(kind: PeriodKind, now: string): Range {
  if (kind !== 'custom') return periodOf(kind, now)
  const [from, to] = remembered('balance-custom', '').split('|')
  return /^\d{4}-\d{2}$/.test(from) && /^\d{4}-\d{2}$/.test(to) ? normalizeRange({ from, to }) : periodOf('quarter', now)
}

export function BalancePage() {
  const { data, ledger, loading } = useStore()
  const { economyId } = useView()
  const now = thisMonth()
  const [kind, setKindState] = useState<PeriodKind>(initialKind)
  const [range, setRangeState] = useState<Range>(() => initialRange(kind, now))

  const setRange = (r: Range) => {
    const n = normalizeRange(r)
    setRangeState(n)
    if (kind === 'custom') remember('balance-custom', `${n.from}|${n.to}`)
  }
  const setKind = (k: PeriodKind) => {
    setKindState(k)
    remember('balance-period', k)
    if (k === 'custom') remember('balance-custom', `${range.from}|${range.to}`)
    else setRangeState(periodOf(k, range.to < now ? range.to : now))
  }

  const txs = useMemo(
    // con las devoluciones (ver returns.ts)
    () => (economyId === 'all' ? ledger : ledger.filter((t) => t.economy_id === economyId)),
    [ledger, economyId],
  )
  const s = useMemo(() => summarizeRange(txs, range, data.categories, now), [txs, range, data.categories, now])

  // Ahorro e inversión: solo las libretas propias (no las que paga otra persona)
  const ownEcoIds = new Set(data.economies.filter((e) => !e.settlement).map((e) => e.id))
  const showGoals = economyId === 'all' || ownEcoIds.has(economyId)
  const ownTxs = ledger.filter((t) => ownEcoIds.has(t.economy_id) && (economyId === 'all' || t.economy_id === economyId))
  const own = summarizeRange(ownTxs, range, data.categories, now)
  const goals = goalsInRange(ownTxs, range, data.settings, now)
  const goalTotal = goals.save + goals.invest

  // Patrimonio (es de todas las libretas): cómo ha cambiado entre el mes anterior al periodo y su último mes
  const wealth = useMemo(() => {
    const end = range.to < now ? range.to : now
    if (range.from > now || !data.snapshots.length) return null
    const hist = wealthHistory(data.positions, data.snapshots, end)
    const at = (m: string) => hist.find((h) => h.month === m) ?? { safe: 0, invest: 0, total: 0 }
    const a = at(addMonths(range.from, -1))
    const b = at(end)
    return { safe: b.safe - a.safe, invest: b.invest - a.invest, total: b.total - a.total }
  }, [data.positions, data.snapshots, range, now])

  // Opciones de los desplegables: desde el primer mes con datos (o hace un año) hasta dentro de un año
  const options = useMemo(() => {
    const first = data.transactions.reduce((m, t) => (t.date.slice(0, 7) < m ? t.date.slice(0, 7) : m), addMonths(now, -12))
    const lo = [first, range.from].sort()[0]
    const hi = [addMonths(now, 12), range.to].sort()[1]
    return monthRange(lo, hi)
  }, [data.transactions, now, range])

  if (loading) return <p className="muted">Cargando…</p>

  const chart = s.months.map((m) => ({ name: monthShort(m.month), Ingresos: round(m.income), Gastos: round(m.expense), Balance: round(m.net) }))
  const maxCat = s.byCategory[0]?.value ?? 0
  const isEmpty = s.income === 0 && s.expense === 0 && s.debtPaid === 0

  return (
    <div className="space-y-4">
      {/* En el ordenador el periodo y la libreta se quedan fijos arriba al bajar */}
      <StickyBar className="space-y-3 md:space-y-2">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Tipo de periodo">
          {[...PERIODS.map((p) => ({ kind: p.kind as PeriodKind, label: p.label })), { kind: 'custom' as PeriodKind, label: 'A mi medida' }].map((p) => (
            <button
              key={p.kind}
              className={`chip ${kind === p.kind ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'}`}
              aria-pressed={kind === p.kind}
              onClick={() => setKind(p.kind)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="space-y-3 md:flex md:items-center md:gap-3 md:space-y-0">
          <div className={kind === 'custom' ? 'md:w-96' : 'md:shrink-0'}>
            {kind === 'custom' ? (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label" htmlFor="bal-from">Desde</label>
                  <select id="bal-from" className="input capitalize" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })}>
                    {options.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="bal-to">Hasta</label>
                  <select id="bal-to" className="input capitalize" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })}>
                    {options.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
                  </select>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-1">
                <button className="rounded-full p-2 hover:bg-slate-200/60 dark:hover:bg-slate-800" onClick={() => setRange(shiftRange(range, -1))} aria-label="Periodo anterior">
                  <ChevronLeft size={20} />
                </button>
                <span className="min-w-52 text-center font-semibold capitalize">{rangeLabel(range)}</span>
                <button className="rounded-full p-2 hover:bg-slate-200/60 dark:hover:bg-slate-800" onClick={() => setRange(shiftRange(range, 1))} aria-label="Periodo siguiente">
                  <ChevronRight size={20} />
                </button>
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 md:[&>div]:mx-0 md:[&>div]:px-0"><EconomyChips /></div>
        </div>
      </StickyBar>

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Ingresos" value={money(s.income)} tone="pos" />
        <Stat label="Gastos" value={money(s.expense)} tone="neg" />
        <Stat label="Balance" value={money(s.net)} tone={s.net >= 0 ? 'pos' : 'neg'} />
      </div>

      {isEmpty ? (
        <Empty>No hay movimientos en {rangeLabel(range)}.</Empty>
      ) : (
        <>
          <div className="card grid grid-cols-2 gap-3 text-sm">
            <div>
              <div className="muted">Te ha sobrado</div>
              <div className="text-lg font-semibold tabular-nums">{s.savingsRate === null ? '—' : `${Math.round(s.savingsRate)} %`}</div>
              <div className="text-xs muted">de lo que ha entrado</div>
            </div>
            <div>
              <div className="muted">Gasto medio al mes</div>
              <div className="text-lg font-semibold tabular-nums">{money(s.avgExpense)}</div>
              <div className="text-xs muted">{s.elapsed === 1 ? 'en 1 mes' : `en ${s.elapsed} meses`}{s.fixedExpense > 0 && ` · fijos ${money(s.fixedExpense)} en total`}</div>
            </div>
            {s.debtPaid > 0 && (
              <p className="col-span-2 text-xs muted">
                Además entraron {money(s.debtPaid)} de pagos de lo que te debían. No cuentan en el balance porque son de meses anteriores.
              </p>
            )}
          </div>

          {showGoals && (
            <div className="card space-y-3">
              <h2 className="font-semibold">Ahorro e inversión</h2>
              {goalTotal > 0 ? (
                <>
                  <div className="grid grid-cols-3 gap-2 text-center text-sm">
                    <div>
                      <div className="muted">Meta ahorro</div>
                      <div className="font-semibold tabular-nums">{money(goals.save)}</div>
                    </div>
                    <div>
                      <div className="muted">Meta inversión</div>
                      <div className="font-semibold tabular-nums">{money(goals.invest)}</div>
                    </div>
                    <div>
                      <div className="muted">Te ha sobrado</div>
                      <div className={`font-semibold tabular-nums ${own.net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{money(own.net)}</div>
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-xs muted">
                      <span>Metas sumadas {money(goalTotal)}</span>
                      <span>{own.net >= goalTotal ? '¡Metas cumplidas!' : `Faltan ${money(goalTotal - own.net)}`}</span>
                    </div>
                    <Progress value={own.net} max={goalTotal} color={own.net >= goalTotal ? '#10b981' : '#4f46e5'} />
                  </div>
                </>
              ) : (
                <p className="text-sm muted">Te ha sobrado {money(own.net)}. Pon metas de ahorro e inversión en Ajustes para compararlas aquí.</p>
              )}
              {wealth && (
                <div className="border-t border-slate-100 pt-3 text-sm dark:border-slate-800">
                  <div className="mb-1 muted">Cómo ha cambiado tu patrimonio (todas las libretas)</div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <Change label="Seguro" value={wealth.safe} />
                    <Change label="Invertido" value={wealth.invest} />
                    <Change label="Total" value={wealth.total} />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="card min-w-0">
            <h2 className="mb-2 font-semibold">Mes a mes</h2>
            <div className="h-56">
              <ResponsiveContainer>
                <ComposedChart data={chart} margin={{ left: -18, right: 4, top: 4 }}>
                  <CartesianGrid vertical={false} strokeOpacity={0.15} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} />
                  <Tooltip formatter={(v) => money(Number(v))} cursor={{ fillOpacity: 0.06 }} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Ingresos" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Gastos" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                  <Line dataKey="Balance" stroke="#4f46e5" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <table className="mt-3 w-full text-sm tabular-nums">
              <thead>
                <tr className="text-xs muted">
                  <th className="py-1 text-left font-medium">Mes</th>
                  <th className="py-1 text-right font-medium">Ingresos</th>
                  <th className="py-1 text-right font-medium">Gastos</th>
                  <th className="py-1 text-right font-medium">Balance</th>
                </tr>
              </thead>
              <tbody>
                {s.months.map((m) => (
                  <tr key={m.month} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-1.5 capitalize">{monthShort(m.month)}</td>
                    <td className="py-1.5 text-right">{money(m.income)}</td>
                    <td className="py-1.5 text-right">{money(m.expense)}</td>
                    <td className={`py-1.5 text-right ${m.net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{money(m.net)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-slate-200 font-semibold dark:border-slate-700">
                  <td className="py-1.5">Total</td>
                  <td className="py-1.5 text-right">{money(s.income)}</td>
                  <td className="py-1.5 text-right">{money(s.expense)}</td>
                  <td className={`py-1.5 text-right ${s.net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{money(s.net)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="card">
            <h2 className="mb-2 font-semibold">En qué se ha ido el dinero</h2>
            {s.byCategory.length === 0 ? (
              <Empty>Sin gastos en este periodo</Empty>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {s.byCategory.map((c) => (
                  <li key={c.id}>
                    <div className="mb-1 flex items-center gap-2">
                      <span className="truncate">{c.icon} {c.name}</span>
                      <span className="ml-auto tabular-nums">{money(c.value)}</span>
                      <span className="w-10 text-right text-xs tabular-nums muted">{Math.round((c.value / s.expense) * 100)} %</span>
                    </div>
                    <Progress value={c.value} max={maxCat} color={c.color} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function Change({ label, value }: { label: string; value: number }) {
  const c = value > 0.005 ? 'text-emerald-600 dark:text-emerald-400' : value < -0.005 ? 'text-rose-600 dark:text-rose-400' : ''
  return (
    <div>
      <div className="text-xs muted">{label}</div>
      <div className={`font-semibold tabular-nums ${c}`}>{value > 0.005 ? '+' : ''}{money(value)}</div>
    </div>
  )
}

const round = (n: number) => Math.round(n * 100) / 100
