import { useMemo } from 'react'
import { Area, ComposedChart, CartesianGrid, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, ArrowRight, ArrowRightLeft, Coins, Pencil, Plus, TrendingDown, TrendingUp } from 'lucide-react'
import { money, monthShort, shortDate, thisMonth } from '../../../core/format'
import { useStore } from '../store'
import { POSITION_TYPES, type Entity, type Position, type WealthMove } from '../types'
import { entityColor, entitySeries, investHistory, isInvestment, pct, positionPerf, safeYields, signed, wealthPerf } from '../wealth'
import { usePosName } from './WealthForms'

const up = (n: number) => n >= 0

/** Pastilla verde o roja con el beneficio */
export function GainPill({ gain, ratio, size = 'sm' }: { gain: number; ratio: number | null; size?: 'sm' | 'lg' }) {
  const Icon = up(gain) ? TrendingUp : TrendingDown
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-semibold tabular-nums ${size === 'lg' ? 'px-2.5 py-1 text-sm' : 'px-2 py-0.5 text-xs'} ${
        up(gain) ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300' : 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300'
      }`}
    >
      <Icon size={size === 'lg' ? 15 : 12} />
      {signed(gain)}
      {ratio !== null && <span className="opacity-80">({pct(ratio)})</span>}
    </span>
  )
}

/** Minigráfica de una serie (sin ejes), con relleno suave */
export function Sparkline({ values, color, className = '' }: { values: number[]; color: string; className?: string }) {
  if (values.length < 2) return null
  const w = 120
  const h = 36
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - ((v - min) / span) * (h - 6)] as const)
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const id = `spark-${color.slice(1)}`
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.5" fill={color} />
    </svg>
  )
}

/** Aportado frente a valor, beneficio total y su evolución */
export function PerformanceCard() {
  const { data } = useStore()
  const w = useMemo(() => wealthPerf(data.positions, data.snapshots, data.wealth_moves), [data.positions, data.snapshots, data.wealth_moves])
  const hist = useMemo(
    () => investHistory(data.positions, data.snapshots, data.wealth_moves, thisMonth()).map((h) => ({ name: monthShort(h.month), Aportado: h.contributed, Valor: h.value })),
    [data.positions, data.snapshots, data.wealth_moves],
  )
  if (!data.positions.some(isInvestment)) return null
  const share = w.value > 0 ? Math.min(1, w.contributed / w.value) : 1
  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Rendimiento de tus inversiones</h2>
        <GainPill gain={w.gain} ratio={w.pct} size="lg" />
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-800/60">
          <div className="text-xs muted">Has metido</div>
          <div className="font-semibold tabular-nums">{money(w.contributed)}</div>
        </div>
        <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-800/60">
          <div className="text-xs muted">Vale hoy</div>
          <div className="font-semibold tabular-nums">{money(w.value)}</div>
        </div>
        <div className={`rounded-xl p-2 ${up(w.gain) ? 'bg-emerald-50 dark:bg-emerald-950/40' : 'bg-rose-50 dark:bg-rose-950/40'}`}>
          <div className="text-xs muted">{up(w.gain) ? 'Has ganado' : 'Has perdido'}</div>
          <div className={`font-semibold tabular-nums ${up(w.gain) ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>{money(Math.abs(w.gain))}</div>
        </div>
      </div>
      {/* barra: lo tuyo frente a lo ganado (o perdido) */}
      {w.value > 0 && (
        <div>
          <div className="flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="bg-indigo-500" style={{ width: `${share * 100}%` }} title="Tu dinero" />
            {up(w.gain) && <div className="bg-emerald-500" style={{ width: `${(1 - share) * 100}%` }} title="Beneficio" />}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 text-xs muted">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-indigo-500" /> Tu dinero</span>
            {up(w.gain) && <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Beneficio</span>}
            {w.yields !== 0 && <span>Dividendos y comisiones: {signed(w.yields)}</span>}
            {w.interest !== 0 && <span>Intereses de cuentas: {signed(w.interest)}</span>}
          </div>
        </div>
      )}
      {hist.length >= 2 && (
        <div className="h-48">
          <ResponsiveContainer>
            <ComposedChart data={hist} margin={{ left: -10, right: 4, top: 4 }}>
              <CartesianGrid vertical={false} strokeOpacity={0.15} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} />
              <YAxis tickLine={false} axisLine={false} fontSize={11} />
              <Tooltip formatter={(v) => money(Number(v))} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
              <Area type="monotone" dataKey="Valor" stroke="#10b981" fill="#10b981" fillOpacity={0.2} strokeWidth={2.5} />
              <Line type="stepAfter" dataKey="Aportado" stroke="#6366f1" strokeDasharray="5 4" strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      {w.total !== w.gain && (
        <p className="text-sm">
          Beneficio real total, con intereses: <b className={up(w.total) ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}>{signed(w.total)}</b>
        </p>
      )}
    </div>
  )
}

/** Barra de reparto por banco, con su color */
export function Distribution({ entities, positions }: { entities: Entity[]; positions: Position[] }) {
  const rows = entities
    .map((e) => ({ e, v: positions.filter((p) => p.entity_id === e.id).reduce((a, p) => a + p.balance, 0) }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v)
  const total = rows.reduce((a, x) => a + x.v, 0)
  if (rows.length < 2 || total <= 0) return null
  return (
    <div className="card space-y-2">
      <h2 className="font-semibold">Dónde está tu dinero</h2>
      <div className="flex h-4 gap-0.5 overflow-hidden rounded-full">
        {rows.map((x) => (
          <div key={x.e.id} style={{ width: `${(x.v / total) * 100}%`, background: entityColor(x.e) }} title={`${x.e.name}: ${money(x.v)}`} />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
        {rows.map((x) => (
          <li key={x.e.id} className="flex min-w-0 items-center gap-1.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: entityColor(x.e) }} />
            <span className="min-w-0 truncate">{x.e.name}</span>
            <span className="ml-auto shrink-0 text-xs tabular-nums muted">{Math.round((x.v / total) * 100)} %</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Tarjeta de un banco o bróker: color, total, minigráfica, reparto entre sus cuentas y beneficio de sus inversiones */
export function EntityCard({ entity: e, staleIds, onEdit, onAdd, onPosition }: {
  entity: Entity
  staleIds: Set<string>
  onEdit: () => void
  onAdd: () => void
  onPosition: (p: Position) => void
}) {
  const { data } = useStore()
  const color = entityColor(e)
  const pos = data.positions.filter((p) => p.entity_id === e.id).sort((a, b) => b.balance - a.balance)
  const sum = pos.reduce((a, p) => a + p.balance, 0)
  const series = useMemo(() => entitySeries(data.positions, data.snapshots, e.id, thisMonth()), [data.positions, data.snapshots, e.id])
  const change = series.length >= 2 ? series[series.length - 1].total - series[0].total : 0
  const perf = pos.filter(isInvestment).map((p) => positionPerf(p, data.snapshots, data.wealth_moves))
  const invGain = perf.reduce((a, x) => a + x.gain, 0)
  const invIn = perf.reduce((a, x) => a + x.contributed, 0)
  const positive = pos.filter((p) => p.balance > 0)
  const posTotal = positive.reduce((a, p) => a + p.balance, 0)

  return (
    <div className="card relative overflow-hidden p-0">
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: color }} />
      <div className="flex items-start gap-3 px-4 pt-4">
        <button onClick={onEdit} aria-label={`Editar ${e.name}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-lg font-bold text-white shadow-sm" style={{ background: color }}>
          {e.name.trim().charAt(0).toUpperCase() || '?'}
        </button>
        <div className="min-w-0 flex-1">
          <button className="flex max-w-full items-center gap-1 text-left" onClick={onEdit}>
            <span className="truncate font-semibold">{e.name}</span>
            <Pencil size={12} className="shrink-0 muted" />
          </button>
          <div className="text-xl font-bold tabular-nums">{money(sum)}</div>
          {perf.length > 0 && invIn > 0 ? (
            <GainPill gain={invGain} ratio={invIn > 0 ? invGain / invIn : null} />
          ) : (
            series.length >= 2 && change !== 0 && <span className={`text-xs font-medium tabular-nums ${up(change) ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{signed(change)} en {series.length} meses</span>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <button className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" style={{ color }} onClick={onAdd} aria-label={`Añadir saldo en ${e.name}`}>
            <Plus size={20} />
          </button>
          <Sparkline values={series.map((s) => s.total)} color={color} className="h-9 w-24" />
        </div>
      </div>

      {positive.length > 1 && posTotal > 0 && (
        <div className="mx-4 mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full">
          {positive.map((p) => (
            <div key={p.id} style={{ width: `${(p.balance / posTotal) * 100}%`, background: POSITION_TYPES[p.type].color }} title={POSITION_TYPES[p.type].label} />
          ))}
        </div>
      )}

      {pos.length === 0 ? (
        <p className="px-4 pb-4 pt-2 text-xs muted">Sin saldos. Pulsa + para añadir una cuenta, ahorro o inversión.</p>
      ) : (
        <ul className="mt-2 px-2 pb-2">
          {pos.map((p) => {
            const inv = isInvestment(p)
            const x = inv ? positionPerf(p, data.snapshots, data.wealth_moves) : null
            const interest = inv ? 0 : safeYields(p, data.wealth_moves)
            const stale = staleIds.has(p.id)
            return (
              <li key={p.id}>
                <button className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60" onClick={() => onPosition(p)}>
                  <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: POSITION_TYPES[p.type].color }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {p.label || POSITION_TYPES[p.type].label}
                      {p.label && <span className="font-normal muted"> · {POSITION_TYPES[p.type].label}</span>}
                    </span>
                    <span className={`block text-xs ${stale ? 'font-semibold text-amber-600 dark:text-amber-400' : 'muted'}`}>
                      {stale && <AlertTriangle size={11} className="mr-0.5 inline" />}
                      {shortDate(p.updated_at)}
                      {x && x.contributed > 0 && <span className="font-normal muted"> · metido {money(x.contributed)}</span>}
                      {interest !== 0 && <span className="font-normal muted"> · intereses {signed(interest)}</span>}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold tabular-nums">{money(p.balance)}</span>
                    {x && x.contributed > 0 && <GainPill gain={x.gain} ratio={x.pct} />}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Historial de traspasos y rendimientos */
export function MovesList({ onOpen }: { onOpen: (m: WealthMove) => void }) {
  const { data } = useStore()
  const name = usePosName()
  const byId = new Map(data.positions.map((p) => [p.id, p]))
  const list = data.wealth_moves.filter((m) => m.kind !== 'opening').sort((a, b) => b.date.localeCompare(a.date))
  if (data.movesMissing || !list.length) return null
  return (
    <div className="card p-0">
      <h2 className="px-4 pt-4 font-semibold">Traspasos y rendimientos</h2>
      <ul className="max-h-96 overflow-y-auto px-2 py-2">
        {list.map((m) => {
          const from = m.from_position_id ? byId.get(m.from_position_id) : undefined
          const to = m.to_position_id ? byId.get(m.to_position_id) : undefined
          const y = m.kind === 'yield'
          return (
            <li key={m.id}>
              <button className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60" onClick={() => onOpen(m)}>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${y ? (m.amount >= 0 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300') : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300'}`}>
                  {y ? <Coins size={17} /> : <ArrowRightLeft size={17} />}
                </span>
                <span className="min-w-0 flex-1">
                  {y ? (
                    <span className="block truncate text-sm font-medium">{m.notes || 'Rendimiento'} <span className="font-normal muted">· {name(from, 'Cuenta borrada')}</span></span>
                  ) : (
                    <span className="flex min-w-0 items-center gap-1 text-sm font-medium">
                      <span className="truncate">{name(from, 'Fuera')}</span>
                      <ArrowRight size={13} className="shrink-0 muted" />
                      <span className="truncate">{name(to, 'Fuera')}</span>
                    </span>
                  )}
                  <span className="block truncate text-xs muted">
                    {shortDate(m.date)}
                    {!y && m.notes && ` · ${m.notes}`}
                    {y && to && ` · cobrado en ${name(to)}`}
                    {m.tx_id && ' · también en Movimientos'}
                  </span>
                </span>
                <span className={`shrink-0 font-semibold tabular-nums ${y ? (m.amount >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400') : ''}`}>
                  {y ? signed(m.amount) : money(m.amount)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
