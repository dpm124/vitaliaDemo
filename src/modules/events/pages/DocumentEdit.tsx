import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Copy, Download, Eye, Loader2, Pencil } from 'lucide-react'
import { DeleteButton, Empty } from '../../../core/ui'
import { parseAmount, today } from '../../../core/format'
import { docTitle, EVENT_TYPES, fileName, KIND_LABEL, METHODS, nextNumber } from '../docs'
import { buildPdf, downloadBlob } from '../pdf'
import { db } from '../db'
import { useStore } from '../store'
import type { DocData, DocItem } from '../types'
import { DocPreview } from '../components/DocPreview'
import { ErrorBanner } from '../components/bits'

const fmt = (n: number) => (n ? String(n).replace('.', ',') : '')

/** Editar un justificante o una petición de señal: todo editable, se guarda solo, vista previa al lado y PDF con un toque */
export function DocumentEditPage() {
  const { id } = useParams()
  const { data, error, clearError } = useStore()
  const doc = data.documents.find((x) => x.id === id)
  if (!doc)
    return (
      <div className="space-y-4">
        <Link to="/eventos/documentos" className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 dark:text-indigo-400">
          <ChevronLeft size={16} /> Documentos
        </Link>
        <ErrorBanner error={error} onClose={clearError} />
        <Empty>Este documento ya no existe.</Empty>
      </div>
    )
  return <Editor key={doc.id} doc={doc} />
}

function Editor({ doc }: { doc: DocItem }) {
  const { data, error, clearError, run } = useStore()
  const nav = useNavigate()
  const [d, setD] = useState<DocData>(doc.data)
  const [number, setNumber] = useState(doc.number)
  const [money, setMoney] = useState({ total: fmt(doc.data.total), amount: fmt(doc.data.amount), pending: fmt(doc.data.pending) })
  const [pendingTouched, setPendingTouched] = useState(false)
  const [view, setView] = useState<'edit' | 'preview'>('edit')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(true)
  const event = doc.event_id ? data.events.find((e) => e.id === doc.event_id) : undefined

  // guardado automático (un segundo después de dejar de escribir)
  const latest = useRef({ d, number })
  useEffect(() => {
    latest.current = { d, number }
  }, [d, number])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const save = async () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const { d: dd, number: nn } = latest.current
    await run(() => db.update('documents', doc.id, { data: dd, number: nn.slice(0, 20), title: docTitle(doc.kind, dd), updated_at: new Date().toISOString() }))
    setSaved(true)
  }
  const touch = () => {
    setSaved(false)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(save, 1000)
  }
  useEffect(
    () => () => {
      // al salir, guardar lo pendiente
      if (timer.current) {
        clearTimeout(timer.current)
        void save()
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const set = <K extends keyof DocData>(k: K, v: DocData[K]) => {
    setD((x) => ({ ...x, [k]: v }))
    touch()
  }
  /** Importes: el pendiente se calcula solo (total − importe) hasta que lo cambies a mano */
  const setAmount = (k: 'total' | 'amount' | 'pending', v: string) => {
    const next = { ...money, [k]: v }
    const n = (s: string) => {
      const x = s.trim() ? parseAmount(s) : 0
      return Number.isFinite(x) && x >= 0 ? Math.round(x * 100) / 100 : 0
    }
    const touched = pendingTouched || k === 'pending'
    if (k === 'pending') setPendingTouched(true)
    const paidBefore = doc.kind === 'receipt' && event ? data.payments.filter((p) => p.event_id === event.id && p.received).reduce((s, p) => s + p.amount, 0) : n(next.amount)
    const pending = touched ? n(next.pending) : Math.max(0, Math.round((n(next.total) - Math.max(paidBefore, n(next.amount))) * 100) / 100)
    setMoney(touched ? next : { ...next, pending: fmt(pending) })
    setD((x) => ({ ...x, total: n(next.total), amount: n(next.amount), pending }))
    touch()
  }

  async function download() {
    setBusy(true)
    try {
      await save()
      downloadBlob(await buildPdf(doc.kind, latest.current.d, latest.current.number, data.profile), fileName(doc.kind, latest.current.d, latest.current.number))
    } finally {
      setBusy(false)
    }
  }

  async function duplicate() {
    const t = today()
    const copy = { ...d, issuedOn: t }
    let newId = ''
    await run(async () => {
      const [c] = await db.insert('documents', [{ event_id: doc.event_id, kind: doc.kind, number: nextNumber(data.documents, t.slice(0, 4)), title: docTitle(doc.kind, copy), data: copy }])
      newId = c.id
    })
    if (newId) nav(`/eventos/documento/${newId}`)
  }

  const chips = (k: keyof DocData, options: string[]) => (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o} type="button" className={`chip px-2.5 py-1 text-xs ${d[k] === o ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`} onClick={() => set(k, o as never)}>
          {o}
        </button>
      ))}
    </div>
  )
  const input = (k: keyof DocData, label: string, placeholder = '', type = 'text') => (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" type={type} value={String(d[k] ?? '')} onChange={(e) => set(k, e.target.value as never)} placeholder={placeholder} />
    </label>
  )
  const moneyInput = (k: 'total' | 'amount' | 'pending', label: string) => (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" inputMode="decimal" value={money[k]} onChange={(e) => setAmount(k, e.target.value)} placeholder="0" />
    </label>
  )

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <div className="flex items-center justify-between gap-2">
        <Link to={event ? `/eventos/evento/${event.id}` : '/eventos/documentos'} className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 dark:text-indigo-400">
          <ChevronLeft size={16} /> {event ? event.name : 'Documentos'}
        </Link>
        <span className="text-xs muted">{saved ? 'Guardado' : 'Guardando…'}</span>
      </div>
      <ErrorBanner error={error} onClose={clearError} />
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{KIND_LABEL[doc.kind]}</h1>
        <p className="text-sm muted">
          Nº {number} · {d.client || 'sin nombre'}
        </p>
      </div>
      {!data.profile && (
        <Link to="/eventos/documentos" className="block rounded-2xl bg-amber-50 p-3 text-sm ring-1 ring-amber-200 dark:bg-amber-950/40 dark:ring-amber-900">
          Aún no has puesto tus datos (nombre, DNI, logo y firma). <b>Ponlos en Documentos → Tus datos</b> y saldrán en todos los documentos.
        </Link>
      )}

      {/* En el móvil: pestañas; en pantalla grande, todo a la vez */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 md:hidden dark:bg-slate-800">
        {(['edit', 'preview'] as const).map((v) => (
          <button key={v} className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium ${view === v ? 'bg-white shadow-xs dark:bg-slate-900' : 'muted'}`} onClick={() => setView(v)}>
            {v === 'edit' ? <Pencil size={15} /> : <Eye size={15} />} {v === 'edit' ? 'Rellenar' : 'Vista previa'}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <div className={`space-y-4 ${view === 'edit' ? '' : 'hidden md:block'}`}>
          <Section title="Cliente">
            {input('client', 'Nombre de quien paga', 'María José López')}
            {chips('treatment', ['D.', 'D.ª', 'D./D.ª'])}
            {input('clientId', 'DNI/NIE (opcional)', 'Si lo dejas vacío, sale una línea para rellenar')}
          </Section>

          <Section title="Evento">
            {input('eventType', 'Tipo de evento', 'Boda religiosa')}
            {chips('eventType', EVENT_TYPES)}
            <div className="grid grid-cols-2 gap-3">
              {input('eventDate', 'Fecha', '23/07/2027')}
              {input('time', 'Hora', '18h')}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {input('duration', 'Duración', '1 hora')}
              {input('pack', 'Pack contratado', 'Dúo violín y violonchelo')}
            </div>
            {input('place', 'Lugar y localidad', 'Iglesia San Julián (Santa Olalla)')}
            <label className="block">
              <span className="label">Otras condiciones (una por línea)</span>
              <textarea className="input min-h-20" value={d.extra} onChange={(e) => set('extra', e.target.value)} placeholder={'Llevar equipo de sonido\nPosible cóctel: dúo (350 €)'} />
            </label>
          </Section>

          <Section title={doc.kind === 'receipt' ? 'Pago' : 'Señal'}>
            <div className="grid grid-cols-3 gap-3">
              {moneyInput('total', 'Precio total')}
              {moneyInput('amount', doc.kind === 'receipt' ? 'Recibido' : 'Señal')}
              {moneyInput('pending', doc.kind === 'receipt' ? 'Pendiente' : 'Resto')}
            </div>
            <div>
              <span className="label">{doc.kind === 'receipt' ? 'Forma de pago' : 'Cómo te la pagan'}</span>
              {chips('method', METHODS)}
            </div>
            {input('payInfo', doc.kind === 'receipt' ? 'Detalle del pago (opcional)' : 'Datos para pagar', doc.kind === 'receipt' ? '' : 'Bizum al 600 000 000 · ES00 0000 …')}
            <div className="grid grid-cols-2 gap-3">
              {input('payDate', doc.kind === 'receipt' ? 'Fecha del pago' : 'Pagar antes del', '', 'date')}
              {input('concept', 'Concepto')}
            </div>
          </Section>

          <Section title="Documento">
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="label">Número</span>
                <input
                  className="input"
                  value={number}
                  maxLength={20}
                  onChange={(e) => {
                    setNumber(e.target.value)
                    touch()
                  }}
                />
              </label>
              {input('issuedOn', 'Fecha del documento', '', 'date')}
            </div>
            {input('city', 'Ciudad donde se firma', 'Villanueva')}
          </Section>

          <div className="flex gap-2">
            <DeleteButton label="Borrar documento" onConfirm={() => run(() => db.remove('documents', doc.id)).then((ok) => ok && nav(event ? `/eventos/evento/${event.id}` : '/eventos/documentos', { replace: true }))} />
            <button className="btn-ghost flex-1" onClick={duplicate}>
              <Copy size={16} /> Duplicar
            </button>
          </div>
        </div>

        <div className={`space-y-3 md:sticky md:top-4 ${view === 'preview' ? '' : 'hidden md:block'}`}>
          <DocPreview kind={doc.kind} d={d} number={number} profile={data.profile} />
          <button className="btn-primary hidden w-full md:flex" onClick={download} disabled={busy}>
            {busy ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />} Descargar PDF
          </button>
        </div>
      </div>

      {/* Botón fijo en el móvil, encima de la barra de abajo */}
      <div className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 px-4 md:hidden">
        <button className="btn-primary w-full shadow-lg" onClick={download} disabled={busy}>
          {busy ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />} Descargar PDF
        </button>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  )
}
