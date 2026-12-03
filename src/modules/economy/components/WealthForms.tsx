import { useMemo, useState } from 'react'
import { ArrowRight, ArrowRightLeft, Coins } from 'lucide-react'
import { money, parseAmount, shortDate, today } from '../../../core/format'
import { DeleteButton, Switch } from '../../../core/ui'
import { ownEconomiesFirst } from '../calc'
import { db } from '../db'
import { useStore } from '../store'
import { POSITION_TYPES, type Entity, type Position, type PositionType, type Snapshot, type WealthMove } from '../types'
import { entityColor, firstSnapshot, isInvestment, pct, positionPerf, signed, transferEffect } from '../wealth'
import { ColorPicker } from './ColorPicker'

/** "Trade Republic · Inversión" */
export function usePosName() {
  const { data } = useStore()
  return useMemo(() => {
    const ent = new Map(data.entities.map((e) => [e.id, e.name]))
    return (p: Position | undefined | null, outside = 'Fuera de Patrimonio') => {
      if (!p) return outside
      const e = ent.get(p.entity_id) ?? ''
      const what = p.label || POSITION_TYPES[p.type].label
      return e && e !== what ? `${e} · ${what}` : what
    }
  }, [data.entities])
}


/**
 * Pone saldos nuevos a una fecha (saldo actual + foto en el historial) y devuelve cómo deshacerlo.
 * Solo toca las cuentas cuya última actualización no es posterior a esa fecha.
 */
async function setBalances(changes: { p: Position; balance: number }[], date: string, snaps: Snapshot[]) {
  const undo: (() => Promise<unknown>)[] = []
  for (const { p, balance } of changes) {
    if (date < p.updated_at) continue
    const prev = snaps.find((s) => s.position_id === p.id && s.date === date)
    await db.update('positions', p.id, { balance, updated_at: date })
    const made = await db.insert('snapshots', [{ position_id: p.id, date, balance }])
    undo.push(async () => {
      await db.update('positions', p.id, { balance: p.balance, updated_at: p.updated_at })
      if (prev) await db.update('snapshots', prev.id, { balance: prev.balance })
      else for (const s of made) await db.remove('snapshots', s.id)
    })
  }
  return async () => {
    for (const u of undo.reverse()) await u()
  }
}

function Preview({ p, next, name }: { p: Position | undefined; next: number | undefined; name: (p: Position) => string }) {
  if (!p) return null
  return (
    <li className="flex items-center justify-between gap-2">
      <span className="min-w-0 truncate">{name(p)}</span>
      {next === undefined ? (
        <span className="shrink-0 text-xs text-amber-700 dark:text-amber-400">Tiene un saldo del {shortDate(p.updated_at)}: no se cambia</span>
      ) : (
        <span className="flex shrink-0 items-center gap-1 tabular-nums">
          <span className="muted">{money(p.balance)}</span> <ArrowRight size={13} /> <b>{money(next)}</b>
        </span>
      )}
    </li>
  )
}

function PositionSelect({ id, value, onChange, positions, outside }: { id: string; value: string; onChange: (v: string) => void; positions: Position[]; outside?: string }) {
  const name = usePosName()
  return (
    <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {outside !== undefined && <option value="">{outside}</option>}
      {positions.map((p) => (
        <option key={p.id} value={p.id}>{name(p)} ({money(p.balance)})</option>
      ))}
    </select>
  )
}

const YIELD_KINDS = [
  { k: 'Dividendo', neg: false },
  { k: 'Intereses', neg: false },
  { k: 'Cupón', neg: false },
  { k: 'Comisión', neg: true },
  { k: 'Otro', neg: false },
] as const

/**
 * Mover dinero entre tus cuentas (traspaso) o apuntar un rendimiento (dividendo, intereses, comisión).
 * Con `move` se edita uno ya guardado (entonces no se tocan los saldos).
 */
export function MoveForm({ move, kind: kind0 = 'transfer', onDone, notify }: {
  move: WealthMove | null
  kind?: 'transfer' | 'yield'
  onDone: () => void
  notify: (text: string, undo: () => unknown) => void
}) {
  const { data, run } = useStore()
  const name = usePosName()
  const positions = useMemo(() => {
    const order = new Map(data.entities.map((e) => [e.id, e.sort]))
    return [...data.positions].sort((a, b) => (order.get(a.entity_id) ?? 0) - (order.get(b.entity_id) ?? 0) || name(a).localeCompare(name(b)))
  }, [data.positions, data.entities, name])
  const firstSafe = positions.find((p) => !isInvestment(p))?.id ?? ''
  const firstInv = positions.find(isInvestment)?.id ?? ''

  const [kind, setKind] = useState<'transfer' | 'yield'>(move?.kind === 'yield' ? 'yield' : kind0)
  const [from, setFrom] = useState(move ? (move.from_position_id ?? '') : kind0 === 'yield' ? firstInv || firstSafe : firstSafe)
  const [to, setTo] = useState(move ? (move.to_position_id ?? '') : kind0 === 'yield' ? '' : firstInv)
  const [amount, setAmount] = useState(move ? String(Math.abs(move.amount)).replace('.', ',') : '')
  const [date, setDate] = useState(move?.date ?? today())
  const [ykind, setYkind] = useState<string>(() => YIELD_KINDS.find((y) => move?.notes.startsWith(y.k))?.k ?? 'Dividendo')
  const [notes, setNotes] = useState(move ? move.notes.replace(/^(Dividendo|Intereses|Cupón|Comisión|Otro)( · )?/, '') : '')
  const [update, setUpdate] = useState(!move)
  const ownEco = ownEconomiesFirst(data.economies)
  const incomeCat = data.categories.find((c) => c.kind === 'income' && !c.archived && c.name.toLowerCase() === 'inversión')
  const [asIncome, setAsIncome] = useState(false)
  const [eco, setEco] = useState(ownEco[0]?.id ?? '')
  const [err, setErr] = useState('')

  const neg = kind === 'yield' && YIELD_KINDS.find((y) => y.k === ykind)?.neg
  const n = parseAmount(amount)
  const valid = Number.isFinite(n) && n > 0
  const fromP = data.positions.find((p) => p.id === from)
  const toP = data.positions.find((p) => p.id === to)
  // en un rendimiento, si no eliges dónde se cobra, se queda en la misma cuenta
  const landP = kind === 'yield' ? (toP ?? fromP) : toP
  const effect = valid
    ? kind === 'transfer'
      ? transferEffect(fromP, toP, n, date)
      : { from: undefined, to: landP && date >= landP.updated_at ? Math.round((landP.balance + (neg ? -n : n)) * 100) / 100 : undefined }
    : { from: undefined, to: undefined }

  async function save() {
    if (!valid) return setErr('Escribe un importe mayor que 0')
    if (kind === 'transfer' && !from && !to) return setErr('Elige al menos una de tus cuentas')
    if (kind === 'transfer' && from === to) return setErr('Elige dos cuentas distintas')
    if (kind === 'yield' && !from) return setErr('Elige qué cuenta lo ha generado')
    const label = kind === 'yield' ? [ykind, notes.trim()].filter(Boolean).join(' · ') : notes.trim()
    const row = {
      kind,
      date,
      from_position_id: from || null,
      to_position_id: kind === 'yield' ? (to && to !== from ? to : null) : to || null,
      amount: neg ? -n : n,
      notes: label.slice(0, 300),
    }
    let undoBal: (() => Promise<void>) | null = null
    let madeId = ''
    let txId = ''
    await run(async () => {
      if (move) {
        await db.update('wealth_moves', move.id, row)
        return
      }
      if (kind === 'yield' && asIncome && !neg && eco) {
        txId = (await db.insert('transactions', [{ economy_id: eco, kind: 'income', date, description: `${ykind}: ${name(fromP)}`.slice(0, 200), category_id: incomeCat?.id ?? null, amount: n, is_fixed: false, recurring_id: null }]))[0].id
      }
      madeId = (await db.insert('wealth_moves', [{ ...row, tx_id: txId || null }]))[0].id
      if (update) {
        const ch: { p: Position; balance: number }[] = []
        if (kind === 'transfer') {
          if (fromP && effect.from !== undefined) ch.push({ p: fromP, balance: effect.from })
          if (toP && effect.to !== undefined) ch.push({ p: toP, balance: effect.to })
        } else if (landP && effect.to !== undefined) ch.push({ p: landP, balance: effect.to })
        undoBal = await setBalances(ch, date, data.snapshots)
      }
    })
    onDone()
    if (!move && madeId)
      notify(kind === 'transfer' ? `Traspaso de ${money(n)} apuntado` : `${ykind} de ${money(neg ? -n : n)} apuntado`, () =>
        run(async () => {
          await db.remove('wealth_moves', madeId)
          if (txId) await db.remove('transactions', txId)
          if (undoBal) await undoBal()
        }),
      )
  }

  if (!data.positions.length) return <p className="text-sm muted">Primero añade tus cuentas con el botón «Entidad» y el + de cada una.</p>

  return (
    <div className="space-y-3">
      {!move && (
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm dark:bg-slate-800">
          {([['transfer', 'Mover dinero', ArrowRightLeft], ['yield', 'Rendimiento', Coins]] as const).map(([k, l, Icon]) => (
            <button
              key={k}
              type="button"
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 font-medium ${kind === k ? 'bg-white shadow-xs dark:bg-slate-700' : 'muted'}`}
              onClick={() => {
                setKind(k)
                setErr('')
                if (k === 'yield') { setFrom(firstInv || from); setTo('') } else { setFrom(firstSafe); setTo(firstInv) }
              }}
            >
              <Icon size={16} /> {l}
            </button>
          ))}
        </div>
      )}
      <p className="text-xs muted">
        {kind === 'transfer'
          ? 'Dinero tuyo que pasa de una cuenta a otra (p. ej. comprar acciones desde tu cuenta). No cuenta como gasto ni como beneficio.'
          : 'Lo que gana o pierde una cuenta sin que metas dinero: dividendos, intereses, cupones o comisiones.'}
      </p>

      {kind === 'transfer' ? (
        <div className="grid items-end gap-2 sm:grid-cols-[1fr_auto_1fr]">
          <div className="min-w-0">
            <label className="label" htmlFor="mfrom">Sale de</label>
            <PositionSelect id="mfrom" value={from} onChange={setFrom} positions={positions} outside="Fuera (otro sitio)" />
          </div>
          <ArrowRight size={18} className="mx-auto rotate-90 muted sm:mb-3 sm:rotate-0" />
          <div className="min-w-0">
            <label className="label" htmlFor="mto">Llega a</label>
            <PositionSelect id="mto" value={to} onChange={setTo} positions={positions} outside="Fuera (otro sitio)" />
          </div>
        </div>
      ) : (
        <>
          <div>
            <span className="label">Qué es</span>
            <div className="flex flex-wrap gap-2">
              {YIELD_KINDS.map((y) => (
                <button key={y.k} type="button" onClick={() => setYkind(y.k)} className={`rounded-full px-3 py-1.5 text-sm font-medium ring-1 ${ykind === y.k ? (y.neg ? 'bg-rose-600 text-white ring-transparent' : 'bg-emerald-600 text-white ring-transparent') : 'ring-slate-200 dark:ring-slate-700'}`}>
                  {y.k}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="yfrom">Lo genera</label>
            <PositionSelect id="yfrom" value={from} onChange={setFrom} positions={positions} />
          </div>
          <div>
            <label className="label" htmlFor="yto">{neg ? 'Se cobra de' : 'Lo cobras en'}</label>
            <select id="yto" className="input" value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">La misma cuenta</option>
              {positions.filter((p) => p.id !== from).map((p) => <option key={p.id} value={p.id}>{name(p)}</option>)}
            </select>
          </div>
        </>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="mamount">Importe (€){neg ? ' que te cobran' : ''}</label>
          <input id="mamount" className="input" inputMode="decimal" autoFocus value={amount} onChange={(e) => { setAmount(e.target.value); setErr('') }} />
        </div>
        <div>
          <label className="label" htmlFor="mdate">Fecha</label>
          <input id="mdate" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="mnotes">Nota (opcional)</label>
        <input id="mnotes" maxLength={200} className="input" placeholder={kind === 'transfer' ? 'Ej.: Compra de acciones de Apple' : 'Ej.: Apple, ETF…'} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>

      {!move && (
        <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <Switch checked={update} onChange={setUpdate} label="Actualizar los saldos" offLabel="No cambiar los saldos" hint={update ? undefined : 'Elígelo si ya pusiste los saldos nuevos a mano.'} />
          {update && valid && (
            <ul className="space-y-1 text-sm">
              {kind === 'transfer' ? (
                <>
                  <Preview name={name} p={fromP} next={effect.from} />
                  <Preview name={name} p={toP} next={effect.to} />
                </>
              ) : (
                <Preview name={name} p={landP} next={effect.to} />
              )}
            </ul>
          )}
          {kind === 'yield' && !neg && ownEco.length > 0 && (
            <>
              <Switch checked={asIncome} onChange={setAsIncome} label="Apuntarlo también como ingreso" offLabel="No apuntarlo en Movimientos" hint={asIncome ? `Categoría ${incomeCat ? incomeCat.name : 'sin categoría'}` : undefined} />
              {asIncome && ownEco.length > 1 && (
                <select aria-label="Libreta" className="input" value={eco} onChange={(e) => setEco(e.target.value)}>
                  {ownEco.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              )}
            </>
          )}
        </div>
      )}
      {move && <p className="text-xs muted">Al editar no se cambian los saldos: corrígelos a mano si hace falta.</p>}
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex gap-2">
        {move && (
          <DeleteButton
            label="Borrar"
            onConfirm={async () => {
              await run(() => db.remove('wealth_moves', move.id))
              onDone()
            }}
          />
        )}
        <button className="btn-primary flex-1" onClick={save}>Guardar</button>
      </div>
    </div>
  )
}

/** Poner el saldo (o valor de una inversión) a una fecha; en inversiones enseña el beneficio con ese valor */
export function PositionForm({ pos, entityId, onDone }: { pos: Position | null; entityId: string; onDone: () => void }) {
  const { data, run } = useStore()
  const [type, setType] = useState<PositionType>(pos?.type ?? 'current')
  const [label, setLabel] = useState(pos?.label ?? '')
  const [balance, setBalance] = useState(pos ? String(pos.balance).replace('.', ',') : '')
  const [date, setDate] = useState(today())
  const [notes, setNotes] = useState(pos?.notes ?? '')
  const opening = pos ? data.wealth_moves.find((m) => m.kind === 'opening' && m.to_position_id === pos.id) : undefined
  const first = pos ? firstSnapshot(data.snapshots, pos.id) : undefined
  const [base, setBase] = useState(() => (opening ? String(opening.amount) : first ? String(first.balance) : '').replace('.', ','))
  const [err, setErr] = useState('')
  const history = pos ? data.snapshots.filter((s) => s.position_id === pos.id).sort((a, b) => b.date.localeCompare(a.date)) : []
  const inv = !POSITION_TYPES[type].safe
  const n = parseAmount(balance)
  const preview = pos && inv && Number.isFinite(n) && date >= pos.updated_at ? positionPerf(pos, data.snapshots, data.wealth_moves, undefined, n) : null
  const canBase = !!pos && inv && !data.movesMissing && !!(opening ?? first)

  async function save() {
    if (!Number.isFinite(n)) return setErr('Escribe un saldo válido')
    const b = parseAmount(base)
    if (canBase && base.trim() && (!Number.isFinite(b) || b < 0)) return setErr('Lo que habías metido tiene que ser 0 o más')
    await run(async () => {
      let id = pos?.id
      // la fecha de "última actualización" es la de la foto más reciente
      const latest = !pos || date >= pos.updated_at
      if (pos) await db.update('positions', pos.id, { type, label: label.trim(), notes, ...(latest ? { balance: n, updated_at: date } : {}) })
      else id = (await db.insert('positions', [{ entity_id: entityId, type, label: label.trim(), notes, balance: n, updated_at: date }]))[0].id
      await db.insert('snapshots', [{ position_id: id!, date, balance: n }])
      // "lo que habías metido al empezar": solo se guarda si cambia respecto al primer saldo
      if (canBase && base.trim() && Number.isFinite(b)) {
        const baseDate = opening?.date ?? first!.date
        if (opening) { if (Number(opening.amount) !== b) await db.update('wealth_moves', opening.id, { amount: b }) }
        else if (b !== first!.balance) await db.insert('wealth_moves', [{ kind: 'opening', date: baseDate, from_position_id: null, to_position_id: pos!.id, amount: b, tx_id: null, notes: '' }])
      }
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
          <label className="label" htmlFor="pbal">{inv ? 'Valor (€)' : 'Saldo (€)'}</label>
          <input id="pbal" className="input" inputMode="decimal" autoFocus value={balance} onChange={(e) => { setBalance(e.target.value); setErr('') }} />
        </div>
        <div>
          <label className="label" htmlFor="pdate">A fecha de</label>
          <input id="pdate" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      {preview && (
        <div className={`rounded-xl p-3 text-sm ${preview.gain >= 0 ? 'bg-emerald-50 dark:bg-emerald-950/40' : 'bg-rose-50 dark:bg-rose-950/40'}`}>
          Con este valor has {preview.gain >= 0 ? 'ganado' : 'perdido'}{' '}
          <b className={preview.gain >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}>{money(Math.abs(preview.gain))} ({pct(preview.pct)})</b>{' '}
          sobre {money(preview.contributed)} aportados.
          <span className="block text-xs muted">Si has metido o sacado dinero, apúntalo antes con «Mover dinero» para que no cuente como beneficio.</span>
        </div>
      )}
      {canBase && (
        <div>
          <label className="label" htmlFor="pbase">Dinero que habías metido hasta el {shortDate(opening?.date ?? first!.date)}</label>
          <input id="pbase" className="input" inputMode="decimal" value={base} onChange={(e) => { setBase(e.target.value); setErr('') }} />
          <p className="mt-1 text-xs muted">Si no lo cambias, se toma el primer valor que apuntaste ({money(first?.balance ?? 0)}). Lo que añadas después con «Mover dinero» se suma solo.</p>
        </div>
      )}
      <div>
        <label className="label" htmlFor="pnotes">Notas</label>
        <input id="pnotes" maxLength={300} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex gap-2">
        {pos && <DeleteButton label="Borrar saldo" onConfirm={async () => { await run(() => db.remove('positions', pos.id)); onDone() }} />}
        <button className="btn-primary flex-1" onClick={save}>Guardar</button>
      </div>
      {history.length > 0 && (
        <div>
          <div className="label mt-2">Historial</div>
          <ul className="max-h-48 space-y-1 overflow-y-auto text-sm">
            {history.map((s, i) => {
              const prev = history[i + 1]
              const d = prev ? s.balance - prev.balance : 0
              return (
                <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 dark:bg-slate-800/60">
                  <span className="muted">{new Date(s.date + 'T12:00').toLocaleDateString('es-ES')}</span>
                  {prev && d !== 0 && <span className={`ml-auto text-xs tabular-nums ${d > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{signed(d)}</span>}
                  <span className="tabular-nums">{money(s.balance)}</span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

export function EntityForm({ ent, onDone }: { ent: Entity | null; onDone: () => void }) {
  const { data, run } = useStore()
  const [name, setName] = useState(ent?.name ?? '')
  const [notes, setNotes] = useState(ent?.notes ?? '')
  const [color, setColor] = useState(ent ? entityColor(ent) : '')
  // el color necesita la columna nueva: sin el SQL de esta versión no se envía
  const canColor = !data.movesMissing
  async function save() {
    if (!name.trim()) return
    const c = canColor && color && (ent?.color || color !== entityColor({ name: name.trim() })) ? { color } : {}
    await run(async () => {
      if (ent) await db.update('entities', ent.id, { name: name.trim(), notes, ...c })
      else await db.insert('entities', [{ name: name.trim(), notes, sort: data.entities.length, ...c }])
    })
    onDone()
  }
  return (
    <div className="space-y-3">
      <div>
        <label className="label" htmlFor="ename">Nombre</label>
        <input id="ename" maxLength={60} className="input" autoFocus placeholder="Ej.: Trade Republic, Efectivo…" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      {canColor && <ColorPicker value={color || entityColor({ name: name || '?' })} onChange={setColor} />}
      <div>
        <label className="label" htmlFor="enotes">Notas</label>
        <input id="enotes" maxLength={300} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <div className="flex gap-2">
        {ent && <DeleteButton label="Borrar entidad" onConfirm={async () => { await run(() => db.remove('entities', ent.id)); onDone() }} />}
        <button className="btn-primary flex-1" onClick={save}>Guardar</button>
      </div>
      {ent && <p className="text-xs muted">Borrar la entidad borra también sus saldos y su historial. Los traspasos con otras cuentas se quedan.</p>}
    </div>
  )
}
