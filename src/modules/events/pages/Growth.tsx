import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { money, monthShort, today } from '../../../core/format'
import { Empty } from '../../../core/ui'
import { eventSplit, growth, monthsOf, years } from '../calc'
import { useStore } from '../store'
import { PINK, WINE } from '../components/bits'

/** Crecimiento del negocio: lo facturado y los eventos por mes y por año (según la fecha del evento) */
export function GrowthPage() {
  const { data } = useStore()
  const ys = years(data.events)
  const thisYear = Number(today().slice(0, 4))
  const [year, setYear] = useState(ys.some((y) => y.year === thisYear) || !ys.length ? thisYear : ys.at(-1)!.year)
  const months = monthsOf(data.events, year)
  const cur = ys.find((y) => y.year === year)
  const prev = ys.find((y) => y.year === year - 1)
  const g = growth(prev?.total, cur?.total ?? 0)
  const undated = data.events.filter((e) => !e.event_date).length
  // reparto del año y lo que te queda de cada evento
  const ofYear = data.events.filter((e) => e.event_date?.startsWith(String(year))).sort((a, b) => a.event_date!.localeCompare(b.event_date!))
  const splits = ofYear.map((e) => ({ e, s: eventSplit(e, data.event_musicians, data.expenses) }))
  const generalCosts = data.expenses.filter((x) => !x.event_id && x.date.startsWith(String(year))).reduce((t, x) => t + x.amount, 0)
  const pie = [
    { name: 'Para ti', value: Math.max(0, splits.reduce((t, x) => t + x.s.mine, 0) - generalCosts), color: WINE },
    { name: 'Músicos', value: splits.reduce((t, x) => t + x.s.musicians, 0), color: PINK },
    { name: 'Gastos', value: splits.reduce((t, x) => t + x.s.expenses, 0) + generalCosts, color: '#94a3b8' },
  ].filter((x) => x.value > 0)
  const pieTotal = pie.reduce((t, x) => t + x.value, 0)
  const perEvent = splits.map(({ e, s }) => ({ name: e.name.length > 18 ? `${e.name.slice(0, 17)}…` : e.name, 'Para ti': s.mine }))
  const chart = months.map((m) => ({ name: monthShort(m.month).split(' ')[0], Facturado: m.total, Eventos: m.count }))

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Crecimiento</h1>
      {!ys.length ? (
        <Empty>Cuando tengas eventos con fecha verás aquí cuánto facturas cada mes y cada año.</Empty>
      ) : (
        <>
          <div className="flex items-center justify-center gap-3">
            <button className="btn-ghost px-2.5" onClick={() => setYear(year - 1)} aria-label="Año anterior">
              <ChevronLeft size={18} />
            </button>
            <span className="font-display text-xl font-bold tabular-nums">{year}</span>
            <button className="btn-ghost px-2.5" onClick={() => setYear(year + 1)} aria-label="Año siguiente">
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="card p-3">
              <div className="text-xs font-medium muted">Facturado</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">{money(cur?.total ?? 0)}</div>
            </div>
            <div className="card p-3">
              <div className="text-xs font-medium muted">Eventos</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">{cur?.count ?? 0}</div>
            </div>
            <div className="card p-3">
              <div className="text-xs font-medium muted">vs. {year - 1}</div>
              <div className={`mt-1 text-lg font-semibold tabular-nums ${g === null ? '' : g >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                {g === null ? '—' : `${g > 0 ? '+' : ''}${g} %`}
              </div>
            </div>
          </div>

          <div className="card min-w-0">
            <h2 className="mb-2 font-semibold">Facturado por mes</h2>
            <div className="h-56">
              <ResponsiveContainer>
                <BarChart data={chart} margin={{ left: -12, right: 4, top: 4 }}>
                  <CartesianGrid vertical={false} strokeOpacity={0.15} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} interval={0} />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} />
                  <Tooltip formatter={(v, n) => (n === 'Facturado' ? money(Number(v)) : v)} cursor={{ fillOpacity: 0.06 }} />
                  <Bar dataKey="Facturado" fill={WINE} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {pieTotal > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="card min-w-0">
                <h2 className="mb-1 font-semibold">A dónde va el dinero en {year}</h2>
                <div className="flex items-center gap-3">
                  <div className="h-36 w-36 shrink-0">
                    <ResponsiveContainer>
                      <PieChart>
                        <Pie data={pie} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="95%" paddingAngle={2} stroke="none">
                          {pie.map((p) => (
                            <Cell key={p.name} fill={p.color} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(v) => money(Number(v))} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-1.5 text-sm">
                    {pie.map((p) => (
                      <div key={p.name}>
                        <div className="flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} /> {p.name} <span className="muted">{Math.round((p.value / pieTotal) * 100)} %</span>
                        </div>
                        <div className="pl-4 font-semibold tabular-nums">{money(p.value)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="card min-w-0">
                <h2 className="mb-2 font-semibold">Lo que te queda de cada evento</h2>
                <div style={{ height: Math.max(120, perEvent.length * 34) }}>
                  <ResponsiveContainer>
                    <BarChart data={perEvent} layout="vertical" margin={{ left: 4, right: 12 }}>
                      <XAxis type="number" hide />
                      <YAxis type="category" dataKey="name" width={120} tickLine={false} axisLine={false} fontSize={11} />
                      <Tooltip formatter={(v) => money(Number(v))} cursor={{ fillOpacity: 0.06 }} />
                      <Bar dataKey="Para ti" radius={[0, 4, 4, 0]} barSize={18}>
                        {perEvent.map((p) => (
                          <Cell key={p.name} fill={p['Para ti'] < 0 ? '#e11d48' : WINE} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          <div className="card">
            <h2 className="mb-2 font-semibold">Por año</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {[...ys].reverse().map((y) => {
                const pg = growth(ys.find((p) => p.year === y.year - 1)?.total, y.total)
                return (
                  <button key={y.year} className={`flex w-full items-center gap-3 py-2 text-left ${y.year === year ? 'font-semibold' : ''}`} onClick={() => setYear(y.year)}>
                    <span className="w-14 tabular-nums">{y.year}</span>
                    <span className="flex-1 text-sm muted">
                      {y.count} {y.count === 1 ? 'evento' : 'eventos'}
                    </span>
                    {pg !== null && <span className={`text-xs tabular-nums ${pg >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{`${pg > 0 ? '+' : ''}${pg} %`}</span>}
                    <span className="tabular-nums">{money(y.total)}</span>
                  </button>
                )
              })}
            </div>
            {undated > 0 && <p className="mt-2 text-xs muted">{undated === 1 ? '1 evento sin fecha no cuenta' : `${undated} eventos sin fecha no cuentan`} hasta que le pongas fecha.</p>}
          </div>
        </>
      )}
    </div>
  )
}
