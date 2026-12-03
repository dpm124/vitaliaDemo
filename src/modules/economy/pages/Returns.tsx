import { useState } from 'react'
import { ChevronDown, PackageCheck, PackageOpen, Truck } from 'lucide-react'
import { money, shortDate, today } from '../../../core/format'
import { Empty, PageHeader, useConfirm, useUndo } from '../../../core/ui'
import { db } from '../db'
import { useStore } from '../store'
import { deadlineInfo, pendingReturns } from '../returns'
import { ReturnSheet } from '../components/ReturnForm'
import { Fab } from '../components/TxList'
import { RETURN_STATUS, type Return, type ReturnStatus } from '../types'

/** Devoluciones a tiendas: lo que tienes que devolver, lo que ya enviaste y lo que ya te reembolsaron */
export function ReturnsPage() {
  const { data, run } = useStore()
  const [edit, setEdit] = useState<Return | null>(null)
  const [adding, setAdding] = useState(false)
  const [showDone, setShowDone] = useState(false)
  const [confirm, confirmUi] = useConfirm()
  const [notify, undoUi] = useUndo()
  /** pasa al siguiente estado con la fecha de hoy, después de confirmarlo; se puede deshacer */
  async function advance(r: Return) {
    const refund = r.status === 'sent'
    const what = `«${r.description}»${r.store ? ` (${r.store})` : ''}`
    const ok = await confirm(
      refund
        ? { title: '¿Te ha llegado el dinero?', message: <>¿Confirmas que te han devuelto <b>{money(r.amount)}</b> de {what}? Saldrá de lo pendiente.</>, confirmLabel: 'Sí, lo he recibido' }
        : { title: '¿Ya la has tramitado?', message: <>¿Confirmas que ya has tramitado la devolución de {what}? Quedará esperando los <b>{money(r.amount)}</b>.</>, confirmLabel: 'Sí, tramitada' },
    )
    if (!ok) return
    const before = { status: r.status, sent_at: r.sent_at, refunded_at: r.refunded_at }
    await run(() => db.update('returns', r.id, refund ? { status: 'refunded', refunded_at: today(), sent_at: r.sent_at ?? today() } : { status: 'sent', sent_at: today() }))
    notify(refund ? `Dinero recibido: ${money(r.amount)}` : 'Marcada como tramitada', () => run(() => db.update('returns', r.id, before)))
  }

  const { list: open, total } = pendingReturns(data.returns)
  const toSend = open.filter((r) => r.status === 'pending')
  const waiting = open.filter((r) => r.status === 'sent')
  const done = data.returns.filter((r) => r.status === 'refunded').sort((a, b) => (b.refunded_at ?? b.date).localeCompare(a.refunded_at ?? a.date))

  return (
    <div className="space-y-3">
      <PageHeader title="Devoluciones" />
      {data.returnsMissing ? (
        <p className="card text-sm muted">
          Las devoluciones aún no están preparadas en la base de datos. Hay que ejecutar una vez el SQL de devoluciones en Supabase (SQL Editor). Lo demás funciona con normalidad.
        </p>
      ) : !data.returns.length ? (
        <Empty>
          Apunta aquí lo que vas a devolver a una tienda (por ejemplo, un paquete de Amazon).
          <br />
          <br />
          Puedes buscar el gasto o, si no lo encuentras, apuntarla suelta. Desde ese momento deja de contar como gasto del mes, y cuando te reembolsen no tienes que apuntar ningún ingreso.
          <button className="btn-primary mx-auto mt-4" onClick={() => setAdding(true)}>Apuntar una devolución</button>
        </Empty>
      ) : (
        <>
          <div className="card text-center">
            <div className="text-sm muted">Te tienen que devolver</div>
            <div className={`mt-1 text-3xl font-bold tabular-nums ${total > 0 ? 'text-sky-600 dark:text-sky-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{money(total)}</div>
            <div className="mt-1 text-xs muted">
              {[toSend.length && `${toSend.length} por tramitar`, waiting.length && `${waiting.length} esperando el dinero`].filter(Boolean).join(' · ') || 'Todo reembolsado'}
            </div>
            <div className="mt-1 text-xs muted">Ya no cuenta en tus gastos del mes.</div>
          </div>
          <Group status="pending" items={toSend} onEdit={setEdit} advance={advance} />
          <Group status="sent" items={waiting} onEdit={setEdit} advance={advance} />
          {done.length > 0 && (
            <div className="card py-2">
              <button className="flex w-full items-center justify-between py-1 text-xs font-semibold uppercase tracking-wide muted" onClick={() => setShowDone(!showDone)} aria-expanded={showDone}>
                Dinero recibido ({done.length})
                <ChevronDown size={16} className={`transition ${showDone ? 'rotate-180' : ''}`} />
              </button>
              {showDone && <Rows items={done} onEdit={setEdit} advance={advance} />}
            </div>
          )}
        </>
      )}
      {!data.returnsMissing && <Fab onClick={() => setAdding(true)} label="Nueva devolución" />}
      <ReturnSheet open={adding} onClose={() => setAdding(false)} />
      <ReturnSheet open={!!edit} onClose={() => setEdit(null)} ret={edit} />
      {confirmUi}
      {undoUi}
    </div>
  )
}

const ICON = { pending: PackageOpen, sent: Truck, refunded: PackageCheck } as const
const TONE: Record<ReturnStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  sent: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
  refunded: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
}

function Group({ status, items, onEdit, advance }: { status: ReturnStatus; items: Return[]; onEdit: (r: Return) => void; advance: (r: Return) => void }) {
  if (!items.length) return null
  return (
    <div className="card py-2">
      <div className="pt-1 text-xs font-semibold uppercase tracking-wide muted">{RETURN_STATUS[status].label}</div>
      <Rows items={items} onEdit={onEdit} advance={advance} />
    </div>
  )
}

const DL_TONE = {
  late: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  soon: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  ok: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
} as const

function Rows({ items, onEdit, advance }: { items: Return[]; onEdit: (r: Return) => void; advance: (r: Return) => void }) {
  const now = today()
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {items.map((r) => {
        const Icon = ICON[r.status]
        const when = r.status === 'refunded' && r.refunded_at ? `dinero recibido el ${shortDate(r.refunded_at)}` : r.status === 'sent' && r.sent_at ? `tramitada el ${shortDate(r.sent_at)}` : `comprada el ${shortDate(r.date)}`
        const dl = deadlineInfo(r, now)
        return (
          <li key={r.id} className="py-3">
            <button className="flex w-full min-w-0 items-center gap-3 text-left" onClick={() => onEdit(r)}>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONE[r.status]}`}>
                <Icon size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{r.description}</span>
                <span className="block truncate text-xs muted">{[r.store, when, !r.tx_id && 'suelta'].filter(Boolean).join(' · ')}</span>
                {r.place && <span className="block truncate text-xs">📍 {r.place}</span>}
                {dl && (
                  <span className={`mt-0.5 inline-block rounded-full px-1.5 py-px text-[11px] font-semibold ${DL_TONE[dl.tone]}`}>
                    ⏰ {dl.text} · hasta el {shortDate(r.deadline!)}
                  </span>
                )}
                {r.notes && <span className="block truncate text-xs italic muted">{r.notes}</span>}
              </span>
              <span className={`shrink-0 font-semibold tabular-nums ${r.status === 'refunded' ? 'muted' : ''}`}>{money(r.amount)}</span>
            </button>
            {r.status !== 'refunded' && (
              <button
                className="ml-13 mt-2 min-h-10 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-600"
                onClick={() => advance(r)}
              >
                {r.status === 'pending' ? 'Marcar como tramitada →' : 'Marcar dinero recibido →'}
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
