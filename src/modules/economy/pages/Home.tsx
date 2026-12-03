import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowRight, Handshake, HandCoins, PackageOpen } from 'lucide-react'
import { addMonths, money, monthName, monthRange, monthShort, today } from '../../../core/format'
import { useAuth } from '../../../core/auth'
import { Empty, Progress, Stat, StickyBar } from '../../../core/ui'
import { goal, ownAmount, settlement, settlementText, summarize } from '../calc'
import { useStore } from '../store'
import { accounts, owedTotal } from '../owed'
import { deadlineInfo, pendingReturns, realTxs } from '../returns'
import { importData } from '../importExport'
import { parseBackup } from '../validate'
import { useView } from '../view'
import { EconomyChips, MonthPicker } from '../components/pickers'
import { Fab, TxList } from '../components/TxList'
import { TxForm } from '../components/TxForm'

export function HomePage() {
  const { data, ledger, loading, error, run } = useStore()
  const { month, economyId } = useView()
  const { user } = useAuth()
  const [adding, setAdding] = useState(false)

  // con las devoluciones: lo que devuelves a una tienda deja de contar como gasto
  const txs = useMemo(() => (economyId === 'all' ? ledger : ledger.filter((t) => t.economy_id === economyId)), [ledger, economyId])
  const s = summarize(txs, month)
  const monthTxs = realTxs(txs).filter((t) => t.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date))

  // Metas: solo cuentan las economías propias (no las que financian otros, como la de los padres)
  const ownEcoIds = new Set(data.economies.filter((e) => !e.settlement).map((e) => e.id))
  const showGoals = economyId === 'all' || ownEcoIds.has(economyId)
  const own = summarize(
    ledger.filter((t) => ownEcoIds.has(t.economy_id) && (economyId === 'all' || t.economy_id === economyId)),
    month,
  )
  const st = data.settings
  const saveGoal = goal(st.savings_mode, st.savings_value, own.income)
  const investGoal = goal(st.invest_mode, st.invest_value, own.income)
  const spendable = own.income - saveGoal - investGoal
  const hasGoals = saveGoal > 0 || investGoal > 0

  // lo que te deben otras personas (préstamos, regalos a medias, listas de cobro): no va por libreta ni por mes
  const owed = owedTotal(data.transactions, data.bills, data.bill_items)
  const debtors = accounts(data.transactions).filter((a) => a.balance >= 0.005)
  // lo que te tienen que devolver las tiendas (tampoco va por libreta ni por mes)
  const refunds = pendingReturns(data.returns)

  const settlements = data.economies
    .filter((e) => e.settlement && (economyId === 'all' || economyId === e.id))
    .map((e) => ({ e, row: settlement(ledger, e, month).filter((r) => r.month <= month).pop() }))

  // hasta 6 meses, empezando como pronto en el primer mes con datos
  const firstMonth = txs.reduce((m, t) => (t.date.slice(0, 7) < m ? t.date.slice(0, 7) : m), month)
  const from = addMonths(month, -5) > firstMonth ? addMonths(month, -5) : firstMonth
  const trend = monthRange(from, month).map((m) => {
    const x = summarize(txs, m)
    return { name: monthShort(m), Ingresos: round(x.income), Gastos: round(x.expense) }
  })

  const byCat = useMemo(() => {
    const map = new Map<string, number>()
    for (const t of monthTxs) if (t.kind === 'expense' && ownAmount(t) > 0) map.set(t.category_id ?? '', (map.get(t.category_id ?? '') ?? 0) + ownAmount(t))
    const cats = new Map(data.categories.map((c) => [c.id, c]))
    return [...map.entries()]
      .map(([id, v]) => ({ name: cats.get(id)?.name ?? 'Sin categoría', icon: cats.get(id)?.icon ?? '🏷️', color: cats.get(id)?.color ?? '#94a3b8', value: round(v) }))
      .sort((a, b) => b.value - a.value)
  }, [monthTxs, data.categories])

  if (loading) return <p className="muted">Cargando…</p>

  return (
    <div className="space-y-4">
      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{error}</p>}
      {__DEMO__ && __DEMO_SEED__ != null && data.transactions.length === 0 && data.entities.length === 0 && (
        <div className="card space-y-2 border-l-4 border-indigo-500">
          <h2 className="font-semibold">Empieza con tus datos</h2>
          <p className="text-sm muted">Carga lo que tenías en el Google Sheets (septiembre a diciembre y tu patrimonio) para ver la app con tus números. También puedes empezar desde cero.</p>
          <button className="btn-primary w-full" onClick={() => run(() => importData(parseBackup(__DEMO_SEED__), data))}>
            Cargar mis datos del Sheets
          </button>
        </div>
      )}
      <StickyBar className="space-y-3 md:flex md:items-center md:gap-3 md:space-y-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <MonthPicker />
        </div>
        <div className="min-w-0 flex-1 md:[&>div]:mx-0 md:[&>div]:px-0"><EconomyChips /></div>
      </StickyBar>

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Ingresos" value={money(s.income)} tone="pos" />
        <Stat label="Gastos" value={money(s.expense)} tone="neg" />
        <Stat label="Balance" value={money(s.net)} tone={s.net >= 0 ? 'pos' : 'neg'} />
      </div>

      {settlements.map(({ e, row }) => (
        <Link key={e.id} to={`/economia/liquidacion/${e.id}`} className="card flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ background: e.color }}>
            <Handshake size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm muted">{e.name} · cuentas con {e.settlement_label || 'quien lo paga'}</span>
            <span className="block font-semibold">{settlementText(row?.balance ?? 0, e.settlement_label, user?.name)}</span>
            <span className="block text-xs muted">Acumulado de todos los meses hasta {monthName(month)}, no solo de este mes</span>
          </span>
          <ArrowRight size={18} className="muted" />
        </Link>
      ))}

      {owed > 0 && (
        <Link to="/economia/cobros" className="card block space-y-2">
          <span className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
              <HandCoins size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm muted">Te deben</span>
              <span className="block text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400">{money(owed)}</span>
            </span>
            <ArrowRight size={18} className="muted" />
          </span>
          {debtors.length > 0 && (
            <ul className="space-y-1 border-t border-slate-100 pt-2 text-sm dark:border-slate-800">
              {debtors.slice(0, 5).map((a) => (
                <li key={a.key} className="flex justify-between gap-2">
                  <span className="truncate">{a.person || 'Sin nombre'}</span>
                  <span className="font-semibold tabular-nums">{money(a.balance)}</span>
                </li>
              ))}
              {debtors.length > 5 && <li className="text-xs muted">y {debtors.length - 5} más…</li>}
            </ul>
          )}
          <span className="block text-xs muted">No cuenta en tus gastos. Toca para ver qué te debe cada uno y apuntar pagos.</span>
        </Link>
      )}

      {refunds.list.length > 0 && (
        <Link to="/economia/devoluciones" className="card flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
            <PackageOpen size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm muted">Devoluciones pendientes</span>
            <span className="block text-lg font-bold tabular-nums text-sky-600 dark:text-sky-400">{money(refunds.total)}</span>
            <span className="block truncate text-xs muted">
              {refunds.list.slice(0, 3).map((r) => r.description).join(', ')}
              {refunds.list.length > 3 ? '…' : ''}
            </span>
            {(() => {
              const next = refunds.list.map((r) => ({ r, d: deadlineInfo(r, today()) })).find((x) => x.d)
              return next?.d ? (
                <span className={`block text-xs font-semibold ${next.d.tone === 'late' ? 'text-rose-600 dark:text-rose-400' : next.d.tone === 'soon' ? 'text-amber-700 dark:text-amber-300' : 'muted'}`}>
                  ⏰ {next.r.description}: {next.d.text.toLowerCase()}
                </span>
              ) : null
            })()}
          </span>
          <ArrowRight size={18} className="muted" />
        </Link>
      )}

      {showGoals && (
        <div className="card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Tu plan del mes</h2>
            <Link to="/economia/ajustes" className="text-sm text-indigo-600 dark:text-indigo-400">Cambiar metas</Link>
          </div>
          {!hasGoals ? (
            <p className="text-sm muted">Aún no tienes metas de ahorro ni de inversión. Ponlas en Ajustes y aquí verás cuánto te queda para gastar.</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 text-center text-sm">
                <div>
                  <div className="muted">Ahorrar</div>
                  <div className="font-semibold tabular-nums">{money(saveGoal)}</div>
                </div>
                <div>
                  <div className="muted">Invertir</div>
                  <div className="font-semibold tabular-nums">{money(investGoal)}</div>
                </div>
                <div>
                  <div className="muted">Para gastar</div>
                  <div className="font-semibold tabular-nums">{money(spendable)}</div>
                </div>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs muted">
                  <span>Gastado {money(own.expense)}</span>
                  <span>{spendable - own.expense >= 0 ? `Te quedan ${money(spendable - own.expense)}` : `Te has pasado ${money(own.expense - spendable)}`}</span>
                </div>
                <Progress value={own.expense} max={Math.max(spendable, 0.01)} color={own.expense > spendable ? '#e11d48' : '#4f46e5'} />
              </div>
            </>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="card min-w-0">
          <h2 className="mb-2 font-semibold">Ingresos y gastos</h2>
          <div className="h-52">
            <ResponsiveContainer>
              <BarChart data={trend} margin={{ left: -18, right: 4, top: 4 }}>
                <CartesianGrid vertical={false} strokeOpacity={0.15} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis tickLine={false} axisLine={false} fontSize={11} />
                <Tooltip formatter={(v) => money(Number(v))} cursor={{ fillOpacity: 0.06 }} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Ingresos" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Gastos" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card min-w-0">
          <h2 className="mb-2 font-semibold">Gastos por categoría</h2>
          {byCat.length === 0 ? (
            <Empty>Sin gastos este mes</Empty>
          ) : (
            <div className="flex items-center gap-3">
              <PieChart width={128} height={128} className="shrink-0">
                <Pie data={byCat} dataKey="value" cx={64} cy={64} innerRadius={38} outerRadius={62} paddingAngle={2} stroke="none" isAnimationActive={false}>
                  {byCat.map((c) => (
                    <Cell key={c.name} fill={c.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => money(Number(v))} />
              </PieChart>
              <ul className="min-w-0 flex-1 space-y-1 text-sm">
                {byCat.slice(0, 6).map((c) => (
                  <li key={c.name} className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                    <span className="truncate">{c.icon} {c.name}</span>
                    <span className="ml-auto tabular-nums muted">{money(c.value)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="font-semibold">Movimientos del mes</h2>
          <Link to="/economia/movimientos" className="text-sm text-indigo-600 dark:text-indigo-400">Ver todos</Link>
        </div>
        {monthTxs.length === 0 ? <Empty>Aún no hay movimientos. Pulsa + para añadir el primero.</Empty> : <TxList txs={monthTxs.slice(0, 6)} showEconomy={economyId === 'all'} />}
      </div>

      <Fab onClick={() => setAdding(true)} />
      <TxForm open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}

const round = (n: number) => Math.round(n * 100) / 100

