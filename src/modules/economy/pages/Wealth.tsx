import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Plus, ShieldCheck, TrendingUp } from 'lucide-react'
import { money, monthShort, parseAmount, shortDate, thisMonth, today } from '../../../core/format'
import { DeleteButton, Empty, PageHeader, Sheet } from '../../../core/ui'
import { wealthHistory } from '../calc'
import { db } from '../db'
import { useStore } from '../store'
import { POSITION_TYPES, type Entity, type Position, type PositionType } from '../types'

export function WealthPage() {
  const { data } = useStore()
  const [chart, setChart] = useState<'split' | 'total'>('split')
  const [editPos, setEditPos] = useState<Position | 'new' | null>(null)
  const [posEntity, setPosEntity] = useState<string>('')
  const [editEnt, setEditEnt] = useState<Entity | 'new' | null>(null)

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

  return (
    <div className="space-y-4">
      <PageHeader title="Patrimonio" right={<button className="btn-ghost py-2 text-sm" onClick={() => setEditEnt('new')}><Plus size={16} /> Entidad</button>} />

      <div className="card bg-linear-to-br from-indigo-600 to-violet-600 text-white ring-0">
        <div className="text-sm opacity-80">Patrimonio total</div>
        <div className="text-3xl font-bold tabular-nums">{money(total)}</div>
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
        <div className="card divide-y divide-slate-100 p-0 dark:divide-slate-800">
          {entities.map((e) => {
            const pos = data.positions.filter((p) => p.entity_id === e.id)
            const sum = pos.reduce((a, p) => a + p.balance, 0)
            return (
              <div key={e.id} className="px-4 py-3">
                <div className="flex items-center gap-1">
                  <button className="min-w-0 flex-1 text-left" onClick={() => setEditEnt(e)} aria-label={`Editar ${e.name}`}>
                    <span className="block truncate font-semibold">{e.name}</span>
                    {e.notes && <span className="block truncate text-xs muted">{e.notes}</span>}
                  </button>
                  {pos.length > 1 && <span className="mr-1 font-semibold tabular-nums">{money(sum)}</span>}
                  <button className="rounded-lg p-1.5 text-indigo-600 hover:bg-slate-100 dark:text-indigo-400 dark:hover:bg-slate-800" onClick={() => { setPosEntity(e.id); setEditPos('new') }} aria-label={`Añadir saldo en ${e.name}`}>
                    <Plus size={18} />
                  </button>
                </div>
                {pos.length === 0 && <p className="text-xs muted">Sin saldos. Pulsa + para añadir una cuenta, ahorro o inversión.</p>}
                <ul className="mt-1 space-y-1">
                  {pos.map((p) => (
                    <li key={p.id}>
                      <button className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60" onClick={() => setEditPos(p)}>
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: POSITION_TYPES[p.type].color }} />
                        <span className="min-w-0 flex-1 truncate text-sm">
                          {POSITION_TYPES[p.type].label}
                          {p.label && <span className="muted"> · {p.label}</span>}
                        </span>
                        <span className="text-xs muted">{shortDate(p.updated_at)}</span>
                        <span className="w-24 text-right font-medium tabular-nums">{money(p.balance)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      )}

      <Sheet open={!!editPos} onClose={() => setEditPos(null)} title={editPos === 'new' ? 'Nuevo saldo' : 'Actualizar saldo'}>
        {editPos && <PositionForm key={editPos === 'new' ? 'new' : editPos.id} pos={editPos === 'new' ? null : editPos} entityId={posEntity} onDone={() => setEditPos(null)} />}
      </Sheet>
      <Sheet open={!!editEnt} onClose={() => setEditEnt(null)} title={editEnt === 'new' ? 'Nueva entidad' : 'Editar entidad'}>
        {editEnt && <EntityForm key={editEnt === 'new' ? 'new' : editEnt.id} ent={editEnt === 'new' ? null : editEnt} onDone={() => setEditEnt(null)} />}
      </Sheet>
    </div>
  )
}

function PositionForm({ pos, entityId, onDone }: { pos: Position | null; entityId: string; onDone: () => void }) {
  const { data, run } = useStore()
  const [type, setType] = useState<PositionType>(pos?.type ?? 'current')
  const [label, setLabel] = useState(pos?.label ?? '')
  const [balance, setBalance] = useState(pos ? String(pos.balance).replace('.', ',') : '')
  const [date, setDate] = useState(today())
  const [notes, setNotes] = useState(pos?.notes ?? '')
  const [err, setErr] = useState('')
  const history = pos ? data.snapshots.filter((s) => s.position_id === pos.id).sort((a, b) => b.date.localeCompare(a.date)) : []

  async function save() {
    const n = parseAmount(balance)
    if (!Number.isFinite(n)) return setErr('Escribe un saldo válido')
    await run(async () => {
      let id = pos?.id
      // la fecha de "última actualización" es la de la foto más reciente
      const latest = !pos || date >= pos.updated_at
      if (pos) await db.update('positions', pos.id, { type, label: label.trim(), notes, ...(latest ? { balance: n, updated_at: date } : {}) })
      else id = (await db.insert('positions', [{ entity_id: entityId, type, label: label.trim(), notes, balance: n, updated_at: date }]))[0].id
      await db.insert('snapshots', [{ position_id: id!, date, balance: n }])
    })
    onDone()
  }

  return (
    <div className="space-y-3">
      <div>
        <span className="label">Tipo</span>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(POSITION_TYPES) as PositionType[]).map((t) => (
            <button
              key={t}
              onClick={() => setType(t)}
              className={`rounded-xl px-3 py-2 text-sm font-medium ring-1 ${type === t ? 'text-white ring-transparent' : 'ring-slate-200 dark:ring-slate-800'}`}
              style={type === t ? { background: POSITION_TYPES[t].color } : undefined}
            >
              {POSITION_TYPES[t].label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs muted">{POSITION_TYPES[type].safe ? 'Dinero seguro: no fluctúa.' : 'Inversión: su valor puede subir o bajar.'} Cada vez que guardas, el saldo queda en el historial.</p>
      </div>
      <div>
        <label className="label" htmlFor="plabel">Nombre (opcional)</label>
        <input id="plabel" maxLength={60} className="input" placeholder="Ej.: Cuenta remunerada, ETF MSCI World…" value={label} onChange={(e) => setLabel(e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="pbal">Saldo (€)</label>
          <input id="pbal" className="input" inputMode="decimal" autoFocus value={balance} onChange={(e) => { setBalance(e.target.value); setErr('') }} />
        </div>
        <div>
          <label className="label" htmlFor="pdate">A fecha de</label>
          <input id="pdate" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="pnotes">Notas</label>
        <input id="pnotes" maxLength={300} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex gap-2">
        {pos && (
          <DeleteButton label="Borrar saldo" onConfirm={async () => { await run(() => db.remove('positions', pos.id)); onDone() }} />
        )}
        <button className="btn-primary flex-1" onClick={save}>Guardar</button>
      </div>
      {history.length > 0 && (
        <div>
          <div className="label mt-2">Historial</div>
          <ul className="max-h-48 space-y-1 overflow-y-auto text-sm">
            {history.map((s) => (
              <li key={s.id} className="flex justify-between rounded-lg bg-slate-50 px-3 py-1.5 dark:bg-slate-800/60">
                <span className="muted">{new Date(s.date + 'T12:00').toLocaleDateString('es-ES')}</span>
                <span className="tabular-nums">{money(s.balance)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function EntityForm({ ent, onDone }: { ent: Entity | null; onDone: () => void }) {
  const { data, run } = useStore()
  const [name, setName] = useState(ent?.name ?? '')
  const [notes, setNotes] = useState(ent?.notes ?? '')
  async function save() {
    if (!name.trim()) return
    await run(async () => {
      if (ent) await db.update('entities', ent.id, { name: name.trim(), notes })
      else await db.insert('entities', [{ name: name.trim(), notes, sort: data.entities.length }])
    })
    onDone()
  }
  return (
    <div className="space-y-3">
      <div>
        <label className="label" htmlFor="ename">Nombre</label>
        <input id="ename" maxLength={60} className="input" autoFocus placeholder="Ej.: Trade Republic, Efectivo…" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="enotes">Notas</label>
        <input id="enotes" maxLength={300} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <div className="flex gap-2">
        {ent && (
          <DeleteButton label="Borrar entidad" onConfirm={async () => { await run(() => db.remove('entities', ent.id)); onDone() }} />
        )}
        <button className="btn-primary flex-1" onClick={save}>Guardar</button>
      </div>
      {ent && <p className="text-xs muted">Borrar la entidad borra también sus saldos y su historial.</p>}
    </div>
  )
}

const round = (n: number) => Math.round(n * 100) / 100
