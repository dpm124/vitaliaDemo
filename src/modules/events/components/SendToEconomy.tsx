import { useEffect, useState } from 'react'
import { money, parseAmount, today } from '../../../core/format'
import type { Economy, Kind } from '../../economy/types'
import { economies, sendToEconomy } from '../economyBridge'

/** Para tu parte de un evento: cuánto te toca, cuánto puedes pasar sin dejar sin cubrir los gastos fijos y cuáles faltan */
export interface Keep {
  /** lo que te toca del evento */
  mine: number
  /** lo máximo que puedes pasar dejando cubiertos músicos y gastos fijos */
  safe: number
  /** gastos fijos que quedan por pagar, p. ej. «dic 105 €» */
  fixed: { label: string; amount: number }[]
}

const fmtNum = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')

/** Hoja para pasar un importe a una libreta de Economía (crea o actualiza el movimiento). Con keep, eliges cuánto pasas y cuánto dejas en el negocio. */
export function SendToEconomy({ kind, amount: initial, description, date, txId, onSent, keep }: { kind: Kind; amount: number; description: string; date: string | null; txId: string | null; onSent: (txId: string, amount: number) => Promise<unknown>; keep?: Keep }) {
  const [typed, setTyped] = useState(fmtNum(initial))
  const parsed = keep ? parseAmount(typed) : initial
  const amount = Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : NaN
  const [list, setList] = useState<Economy[] | null>(null)
  const [economyId, setEconomyId] = useState('')
  const [d, setD] = useState(date && date <= today() ? date : today())
  const [text, setText] = useState(description)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    economies()
      .then((l) => {
        setList(l)
        setEconomyId(l[0]?.id ?? '')
      })
      .catch((e) => setErr((e as Error).message))
  }, [])

  async function send() {
    if (!economyId) return setErr('No tienes ninguna libreta en Economía.')
    if (!Number.isFinite(amount)) return setErr('El importe no es un número válido.')
    if (keep && amount > keep.mine + 0.001) return setErr(`No puedes pasar más de lo que te toca (${money(keep.mine)}).`)
    if (amount <= 0) return setErr(kind === 'income' ? 'No hay nada que pasar: lo que te queda es 0 € o menos.' : 'El importe tiene que ser mayor que 0.')
    setBusy(true)
    try {
      const id = await sendToEconomy({ economyId, kind, date: d, description: text.trim() || description, amount, txId })
      await onSent(id, amount)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {keep ? (
        <KeepBox keep={keep} typed={typed} setTyped={setTyped} amount={amount} />
      ) : (
        <div className="rounded-2xl bg-pink-50 p-3 text-center dark:bg-pink-950/30">
          <div className="text-xs font-medium muted">{kind === 'income' ? 'Ingreso en Economía' : 'Gasto en Economía'}</div>
          <div className="font-display text-3xl font-bold tabular-nums">{money(amount)}</div>
        </div>
      )}
      <label className="block">
        <span className="label">Libreta</span>
        <select className="input" value={economyId} onChange={(e) => setEconomyId(e.target.value)} disabled={!list}>
          {list?.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 block sm:col-span-1">
          <span className="label">Concepto</span>
          <input className="input" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} />
        </label>
        <label className="col-span-2 block sm:col-span-1">
          <span className="label">Fecha</span>
          <input className="input" type="date" value={d} onChange={(e) => setD(e.target.value)} />
        </label>
      </div>
      <p className="text-xs muted">Se apunta en la categoría «Eventos». {txId ? 'Ya lo pasaste antes: se actualiza el mismo movimiento, no se duplica.' : 'Queda marcado para no pasarlo dos veces.'}</p>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <button className="btn-primary w-full" onClick={send} disabled={busy || !list}>
        {txId ? 'Actualizar en Economía' : 'Pasar a Economía'}
      </button>
    </div>
  )
}

/** Elegir cuánto pasas a Economía y cuánto dejas en el negocio para los gastos fijos que vienen */
function KeepBox({ keep, typed, setTyped, amount }: { keep: Keep; typed: string; setTyped: (s: string) => void; amount: number }) {
  const left = Number.isFinite(amount) ? Math.max(0, keep.mine - amount) : 0
  const fixedTotal = keep.fixed.reduce((s, f) => s + f.amount, 0)
  const options = [
    { label: 'Todo', v: keep.mine },
    ...(keep.safe < keep.mine ? [{ label: 'Dejando cubiertos los gastos fijos', v: Math.max(0, keep.safe) }] : []),
  ]
  return (
    <div className="space-y-3 rounded-2xl bg-pink-50 p-3 dark:bg-pink-950/30">
      <div className="flex justify-between text-sm">
        <span className="muted">Te toca de este evento</span>
        <b className="tabular-nums">{money(keep.mine)}</b>
      </div>
      <label className="block">
        <span className="label">Cuánto pasas a Economía (€)</span>
        <input className="input bg-white text-lg font-semibold dark:bg-slate-800" inputMode="decimal" value={typed} onChange={(e) => setTyped(e.target.value)} />
      </label>
      {options.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {options.map((o) => (
            <button key={o.label} type="button" className={`chip px-3 py-1 text-xs ${Math.abs(amount - o.v) < 0.005 ? 'bg-indigo-600 text-white' : 'bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700'}`} onClick={() => setTyped(fmtNum(o.v))}>
              {o.label} · {money(o.v)}
            </button>
          ))}
        </div>
      )}
      <div className="flex justify-between text-sm">
        <span className="muted">Se queda en el negocio</span>
        <b className="tabular-nums">{money(left)}</b>
      </div>
      {fixedTotal > 0 && (
        <p className="text-xs muted">
          Gastos fijos que aún tienes que pagar: {keep.fixed.map((f) => `${f.label} ${money(f.amount)}`).join(', ')}.{' '}
          {keep.safe >= keep.mine ? 'Ya los tienes cubiertos con lo que hay en el negocio.' : keep.safe <= 0 ? 'Con lo que tienes en el negocio aún no los cubres: te conviene dejar todo.' : `Para tenerlos cubiertos, pasa como mucho ${money(keep.safe)}.`}
        </p>
      )}
    </div>
  )
}
