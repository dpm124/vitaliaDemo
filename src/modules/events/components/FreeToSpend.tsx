import { Link } from 'react-router-dom'
import { AlertTriangle, PiggyBank } from 'lucide-react'
import { money } from '../../../core/format'
import { available } from '../calc'
import { useStore } from '../store'
import { BLUSH, PINK, WINE } from './bits'

const GREY = '#94a3b8'

/** Lo que puedes gastar del dinero del negocio sin dejar de cubrir músicos y gastos fijos */
export function FreeToSpend() {
  const { data } = useStore()
  const a = available(data.events, data.payments, data.event_musicians, data.expenses, data.recurring)
  if (a.received === 0 && a.owedFixed === 0 && a.owedMusicians === 0) return null
  const reserved = a.owedMusicians + a.owedFixed
  const base = Math.max(a.holds, reserved, 1)
  const short = a.free < 0
  // ¿lo que aún te van a pagar cubre lo que falta?
  const coveredLater = short && a.free + a.pending >= 0

  return (
    <section className="card space-y-3" aria-label="Libre para gastar">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-sm font-medium muted">
            <PiggyBank size={16} /> Libre para gastar
          </div>
          <div className={`font-display text-3xl font-bold tabular-nums ${short ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>{money(a.free)}</div>
        </div>
        <div className="text-right text-xs muted">
          Tienes del negocio
          <div className="text-base font-semibold tabular-nums text-ink dark:text-slate-100">{money(a.holds)}</div>
        </div>
      </div>

      {/* barra: lo que tienes repartido entre reservado y libre */}
      <div className="flex h-3 w-full overflow-hidden rounded-full" style={{ background: BLUSH }}>
        {a.owedMusicians > 0 && <div style={{ width: `${(a.owedMusicians / base) * 100}%`, background: PINK }} title="Reservado para músicos" />}
        {a.owedFixed > 0 && <div style={{ width: `${(a.owedFixed / base) * 100}%`, background: GREY }} title="Reservado para gastos fijos" />}
        {a.free > 0 && <div style={{ width: `${(a.free / base) * 100}%`, background: WINE }} title="Libre" />}
      </div>
      <div className="grid grid-cols-3 gap-2 text-xs">
        <Dot c={PINK} t="Músicos por pagar" v={a.owedMusicians} />
        <Dot c={GREY} t="Gastos fijos por pagar" v={a.owedFixed} />
        <Dot c={WINE} t="Libre" v={Math.max(0, a.free)} />
      </div>

      {short && (
        <div className="flex gap-2 rounded-xl bg-amber-50 p-2.5 text-sm dark:bg-amber-950/40" role="alert">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
          <span>
            Lo que tienes no cubre lo reservado: faltan <b>{money(-a.free)}</b>.{' '}
            {coveredLater ? `Con lo que te queda por cobrar (${money(a.pending)}) sí llegarás.` : 'Ni con lo que te queda por cobrar llegas: revisa los gastos.'}
          </span>
        </div>
      )}
      <p className="text-xs muted">
        Tienes = cobrado {money(a.received)} − gastos pagados {money(a.spent)} − músicos pagados {money(a.paidMusicians)}
        {a.sent > 0 && ` − pasado a Economía ${money(a.sent)}`}.{' '}
        <Link className="font-medium text-indigo-600 dark:text-indigo-400" to="/eventos/dinero">
          Ver por meses
        </Link>
      </p>
    </section>
  )
}

function Dot({ c, t, v }: { c: string; t: string; v: number }) {
  return (
    <div>
      <div className="flex items-center gap-1 muted">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c }} /> {t}
      </div>
      <div className="font-semibold tabular-nums">{money(v)}</div>
    </div>
  )
}
