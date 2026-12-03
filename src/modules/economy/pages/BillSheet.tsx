import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Copy, Printer, Share2 } from 'lucide-react'
import { money } from '../../../core/format'
import { Empty } from '../../../core/ui'
import { billItems, billText, billTotal } from '../bills'
import { useStore } from '../store'

const day = (iso: string, year = false) =>
  new Date(iso + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: year ? 'long' : 'short', ...(year ? { year: 'numeric' } : {}) })

/** Listado "emitido": lo que se manda a la otra persona (texto para WhatsApp, compartir o PDF) */
export function BillSheetPage() {
  const { id } = useParams()
  const { data } = useStore()
  const [copied, setCopied] = useState(false)
  const bill = data.bills.find((b) => b.id === id)
  if (!bill) return <Empty>Esta lista no existe.</Empty>
  const items = billItems(data.bill_items, bill.id)
  const text = billText(bill, items)
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* sin portapapeles */
    }
  }
  async function share() {
    try {
      await navigator.share({ title: bill!.title, text })
    } catch {
      /* cancelado */
    }
  }

  return (
    <div className="space-y-4">
      <Link to={`/economia/cobros/${bill.id}`} className="no-print flex items-center gap-1 text-sm muted"><ArrowLeft size={16} /> Volver a la lista</Link>

      <article className="card mx-auto max-w-lg space-y-5 p-6 sm:p-8">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-widest muted">Lista de cobro</div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">{bill.title}</h1>
            <p className="mt-1 text-sm muted">{day(bill.date, true)}</p>
          </div>
          <img src="/brand/economia-96.webp" alt="" className="h-12 w-12 shrink-0 rounded-xl" />
        </header>

        {bill.person && (
          <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
            <div className="text-xs muted">Para</div>
            <div className="font-semibold">{bill.person}</div>
          </div>
        )}

        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide muted dark:border-slate-700">
              <th className="py-2 font-medium">Concepto</th>
              <th className="py-2 text-right font-medium">Importe</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-b border-slate-100 align-top dark:border-slate-800">
                <td className="py-2.5 pr-3">
                  {i.link ? <a href={i.link} target="_blank" rel="noopener noreferrer" className="underline decoration-slate-300 underline-offset-2">{i.description}</a> : i.description}
                  {i.date && <span className="ml-1 text-xs muted">· {day(i.date)}</span>}
                </td>
                <td className="py-2.5 text-right tabular-nums">{money(Number(i.amount))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex items-baseline justify-between rounded-xl bg-indigo-50 px-4 py-3 dark:bg-indigo-950/60">
          <span className="font-semibold">Total</span>
          <span className="text-2xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300">{money(billTotal(items))}</span>
        </div>

        {bill.note && <p className="whitespace-pre-line text-sm muted">{bill.note}</p>}
        {bill.paid_at && (
          <p className="text-center text-sm font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">Pagada el {day(bill.paid_at, true)}</p>
        )}
      </article>

      <div className="no-print mx-auto grid max-w-lg gap-2 sm:grid-cols-3">
        <button className="btn-primary w-full" onClick={copy}>{copied ? <><Check size={18} /> Copiado</> : <><Copy size={18} /> Copiar texto</>}</button>
        {canShare && <button className="btn-ghost w-full" onClick={share}><Share2 size={18} /> Compartir</button>}
        {!__DEMO__ && <button className="btn-ghost w-full" onClick={() => window.print()}><Printer size={18} /> PDF / imprimir</button>}
      </div>
      <p className="no-print mx-auto max-w-lg text-center text-xs muted">
        «Copiar texto» deja el listado listo para pegarlo en WhatsApp. «PDF / imprimir» te deja guardarlo como PDF.
      </p>
    </div>
  )
}
