import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, ArrowRightLeft, CalendarCheck, CheckCircle2, Coins, Plus, ShieldCheck, TrendingUp } from 'lucide-react'
import { money, monthShort, shortDate, thisMonth, today } from '../../../core/format'
import { Empty, PageHeader, Sheet, useConfirm, useUndo } from '../../../core/ui'
import { Distribution, EntityCard, MovesList, PerformanceCard } from '../components/WealthCards'
import { EntityForm, MoveForm, PositionForm } from '../components/WealthForms'
import { behindDate, wealthFreshness, wealthHistory } from '../calc'
import { db } from '../db'
import { useStore } from '../store'
import { POSITION_TYPES, type Entity, type Position, type PositionType, type WealthMove } from '../types'

export function WealthPage() {
  const { data, run } = useStore()
  const [confirm, confirmUi] = useConfirm()
  const [notify, undoUi] = useUndo()
  const [chart, setChart] = useState<'split' | 'total'>('split')
  const [editPos, setEditPos] = useState<Position | 'new' | null>(null)
  const [posEntity, setPosEntity] = useState<string>('')
  const [editEnt, setEditEnt] = useState<Entity | 'new' | null>(null)
  const [editMove, setEditMove] = useState<WealthMove | 'transfer' | 'yield' | null>(null)

  const safe = data.positions.filter((p) => POSITION_TYPES[p.type].safe).reduce((a, p) => a + p.balance, 0)
  const invest = data.positions.filter((p) => !POSITION_TYPES[p.type].safe).reduce((a, p) => a + p.balance, 0)
  const total = safe + invest
  const byType = (Object.keys(POSITION_TYPES) as PositionType[]).map((t) => ({
    t,
    v: data.positions.filter((p) => p.type === t).reduce((a, p) => a + p.balance, 0),
  }))

  const history = useMemo(
    () =>
      wealthHistory(data.positions, data.snapshots, thisMonth()).map((h) => ({
        name: monthShort(h.month),
        Seguro: round(h.safe),
        Inversión: round(h.invest),
        Total: round(h.total),
      })),
    [data.positions, data.snapshots],
  )

  const entities = [...data.entities].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
  const entName = new Map(data.entities.map((e) => [e.id, e.name]))
  const posName = (p: Position) => {
    const ent = entName.get(p.entity_id) ?? ''
    const what = p.label || POSITION_TYPES[p.type].label
    return ent && ent !== what ? `${ent} · ${what}` : what
  }

  // ¿Están todos los saldos a la misma fecha? Si no, el total mezcla fechas y no es fiable.
  const fresh = wealthFreshness(data.positions)
  const staleIds = new Set(fresh.stale.map((p) => p.id))

  /** "Lo tengo todo al día": copia el último saldo de cada cuenta atrasada a la fecha de hoy */
  async function markAllUpToDate() {
    const day = today()
    const behind = behindDate(data.positions, day)
    if (!behind.length) return
    const ok = await confirm({
      title: '¿Tienes todo al día?',
      message: (
        <>
          <p>Si estos saldos <b>siguen igual hoy</b>, los pondré a fecha de hoy ({shortDate(day)}) con el mismo importe:</p>
          <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto">
            {behind.map((p) => (
              <li key={p.id} className="flex justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 dark:bg-slate-800/60">
                <span className="min-w-0 truncate">{posName(p)} <span className="muted">({shortDate(p.updated_at)})</span></span>
                <span className="shrink-0 tabular-nums">{money(p.balance)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 muted">Si alguno ha cambiado, cancela y actualízalo a mano.</p>
        </>
      ),
      confirmLabel: 'Sí, todo al día',
    })
    if (!ok) return
    const before = behind.map((p) => ({ id: p.id, updated_at: p.updated_at }))
    let created: string[] = []
    await run(async () => {
      for (const p of behind) await db.update('positions', p.id, { updated_at: day })
      created = (await db.insert('snapshots', behind.map((p) => ({ position_id: p.id, date: day, balance: p.balance })))).map((s) => s.id)
    })
    notify(`${behind.length === 1 ? '1 saldo puesto' : `${behind.length} saldos puestos`} a fecha de hoy`, () =>
      run(async () => {
        for (const id of created) await db.remove('snapshots', id)
        for (const b of before) await db.update('positions', b.id, { updated_at: b.updated_at })
      }),
    )
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Patrimonio" right={<button className="btn-ghost py-2 text-sm" onClick={() => setEditEnt('new')}><Plus size={16} /> Entidad</button>} />

      <div className="card bg-linear-to-br from-indigo-600 to-violet-600 text-white ring-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm opacity-80">Patrimonio total</span>
          {fresh.latest && (fresh.upToDate ? (
            <span className="flex items-center gap-1 rounded-full bg-emerald-400/25 px-2 py-0.5 text-xs font-semibold">
              <CheckCircle2 size={13} /> Al día · {shortDate(fresh.latest)}
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-full bg-amber-300 px-2 py-0.5 text-xs font-bold text-amber-950">
              <AlertTriangle size={13} /> Desactualizado
            </span>
          ))}
        </div>
        <div className={`text-3xl font-bold tabular-nums ${fresh.upToDate ? '' : 'opacity-60'}`}>{money(total)}</div>
        {!fresh.upToDate && <div className="text-xs opacity-90">Mezcla saldos de fechas distintas: no es tu patrimonio real.</div>}
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl bg-white/15 p-2.5">
            <div className="flex items-center gap-1.5 opacity-90"><ShieldCheck size={15} /> Seguro</div>
            <div className="text-lg font-semibold tabular-nums">{money(safe)}</div>
            <div className="text-xs opacity-75">Efectivo, cuentas y ahorro</div>
          </div>
          <div className="rounded-xl bg-white/15 p-2.5">
            <div className="flex items-center gap-1.5 opacity-90"><TrendingUp size={15} /> Inversión</div>
            <div className="text-lg font-semibold tabular-nums">{money(invest)}</div>
            <div className="text-xs opacity-75">Puede subir o bajar</div>
          </div>
        </div>
        {total > 0 && (
          <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-white/20">
            {byType.filter((x) => x.v > 0).map((x) => (
              <div key={x.t} style={{ width: `${(x.v / total) * 100}%`, background: POSITION_TYPES[x.t].color }} title={POSITION_TYPES[x.t].label} />
            ))}
          </div>
        )}
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs opacity-90">
          {byType.filter((x) => x.v > 0).map((x) => (
            <span key={x.t} className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ background: POSITION_TYPES[x.t].color }} /> {POSITION_TYPES[x.t].label} {money(x.v)}
            </span>
          ))}
        </div>
      </div>

      {!fresh.upToDate && (
        <div className="card space-y-3 bg-amber-50 ring-amber-300 dark:bg-amber-950/40 dark:ring-amber-800">
          <div className="flex items-start gap-2">
            <AlertTriangle size={20} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0">
              <h2 className="font-semibold">Faltan {fresh.stale.length === 1 ? '1 saldo' : `${fresh.stale.length} saldos`} por actualizar</h2>
              <p className="text-sm muted">El más reciente es del {shortDate(fresh.latest!)}. Estos se quedaron atrás:</p>
            </div>
          </div>
          <ul className="space-y-1">
            {fresh.stale.map((p) => (
              <li key={p.id}>
                <button className="flex w-full items-center gap-2 rounded-lg bg-white px-3 py-2 text-left text-sm ring-1 ring-amber-200 hover:bg-amber-100 dark:bg-slate-900 dark:ring-amber-900 dark:hover:bg-slate-800" onClick={() => setEditPos(p)}>
                  <span className="min-w-0 flex-1 truncate">{posName(p)}</span>
                  <span className="shrink-0 text-xs font-semibold text-amber-700 dark:text-amber-400">{shortDate(p.updated_at)}</span>
                  <span className="w-20 shrink-0 text-right tabular-nums">{money(p.balance)}</span>
                </button>
              </li>
            ))}
          </ul>
          <button className="btn-primary w-full" onClick={markAllUpToDate}>
            <CalendarCheck size={18} /> ¿Tienes todo al día? Pon todo a hoy
          </button>
          <p className="text-xs muted">Pulsa una cuenta para poner su saldo nuevo, o el botón si ninguna ha cambiado.</p>
        </div>
      )}

      {data.movesMissing ? (
        data.positions.length > 0 && (
          <p className="card text-sm muted">Para apuntar traspasos y rendimientos y ver el beneficio real de cada inversión, falta ejecutar el SQL de Patrimonio en Supabase.</p>
        )
      ) : (
        data.positions.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-primary" onClick={() => setEditMove('transfer')}><ArrowRightLeft size={18} /> Mover dinero</button>
            <button className="btn-ghost ring-1 ring-slate-200 dark:ring-slate-700" onClick={() => setEditMove('yield')}><Coins size={18} /> Rendimiento</button>
          </div>
        )
      )}

      <PerformanceCard />

      <div className="card">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Evolución</h2>
          <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs dark:bg-slate-800">
            {(['split', 'total'] as const).map((k) => (
              <button key={k} className={`rounded-md px-2.5 py-1 font-medium ${chart === k ? 'bg-white shadow-xs dark:bg-slate-700' : 'muted'}`} onClick={() => setChart(k)}>
                {k === 'split' ? 'Por tipo' : 'Total'}
              </button>
            ))}
          </div>
        </div>
        {history.length < 2 ? (
          <Empty>La gráfica aparece cuando actualices saldos en al menos dos meses distintos. Cada actualización queda guardada en el historial.</Empty>
        ) : (
          <div className="h-56">
            <ResponsiveContainer>
              {chart === 'split' ? (
                <AreaChart data={history} margin={{ left: -10, right: 4, top: 4 }}>
                  <CartesianGrid vertical={false} strokeOpacity={0.15} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} />
                  <Tooltip formatter={(v) => money(Number(v))} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                  <Area type="monotone" dataKey="Seguro" stackId="1" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.35} />
                  <Area type="monotone" dataKey="Inversión" stackId="1" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.35} />
                </AreaChart>
              ) : (
                <LineChart data={history} margin={{ left: -10, right: 4, top: 4 }}>
                  <CartesianGrid vertical={false} strokeOpacity={0.15} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} />
                  <Tooltip formatter={(v) => money(Number(v))} />
                  <Line type="monotone" dataKey="Total" stroke="#4f46e5" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {entities.length === 0 && <Empty>Añade tus bancos, brókers o efectivo con el botón "Entidad".</Empty>}
      {entities.length > 0 && (
        <>
          <Distribution entities={entities} positions={data.positions} />
          <div className="grid gap-3 md:grid-cols-2">
            {entities.map((e) => (
              <EntityCard
                key={e.id}
                entity={e}
                staleIds={staleIds}
                onEdit={() => setEditEnt(e)}
                onAdd={() => { setPosEntity(e.id); setEditPos('new') }}
                onPosition={(p) => setEditPos(p)}
              />
            ))}
          </div>
          <MovesList onOpen={(m) => setEditMove(m)} />
        </>
      )}

      <Sheet open={!!editPos} onClose={() => setEditPos(null)} title={editPos === 'new' ? 'Nuevo saldo' : 'Actualizar saldo'}>
        {editPos && <PositionForm key={editPos === 'new' ? 'new' : editPos.id} pos={editPos === 'new' ? null : editPos} entityId={posEntity} onDone={() => setEditPos(null)} />}
      </Sheet>
      <Sheet open={!!editEnt} onClose={() => setEditEnt(null)} title={editEnt === 'new' ? 'Nueva entidad' : 'Editar entidad'}>
        {editEnt && <EntityForm key={editEnt === 'new' ? 'new' : editEnt.id} ent={editEnt === 'new' ? null : editEnt} onDone={() => setEditEnt(null)} />}
      </Sheet>
      <Sheet open={!!editMove} onClose={() => setEditMove(null)} title={editMove && typeof editMove === 'object' ? (editMove.kind === 'yield' ? 'Rendimiento' : 'Traspaso') : 'Mover dinero o rendimiento'}>
        {editMove && (
          <MoveForm
            key={typeof editMove === 'object' ? editMove.id : editMove}
            move={typeof editMove === 'object' ? editMove : null}
            kind={editMove === 'yield' ? 'yield' : 'transfer'}
            onDone={() => setEditMove(null)}
            notify={notify}
          />
        )}
      </Sheet>
      {confirmUi}
      {undoUi}
    </div>
  )
}

const round = (n: number) => Math.round(n * 100) / 100
