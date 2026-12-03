import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUp, Check, Trash2, X } from 'lucide-react'

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-xs sm:items-center" onClick={onClose}>
      <div
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl dark:bg-slate-900 sm:max-w-md sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={title}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="rounded-full p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: 'pos' | 'neg' | 'neutral' }) {
  const c = tone === 'pos' ? 'text-emerald-600 dark:text-emerald-400' : tone === 'neg' ? 'text-rose-600 dark:text-rose-400' : ''
  return (
    <div className="card p-3">
      <div className="text-xs font-medium muted">{label}</div>
      <div className={`mt-1 text-lg font-semibold tabular-nums ${c}`}>{value}</div>
    </div>
  )
}

export function Progress({ value, max, color = '#4f46e5' }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm muted dark:border-slate-700">{children}</div>
}

export function PageHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {right}
    </div>
  )
}

/** Botón de borrar que pide una segunda pulsación para confirmar */
export function DeleteButton({ onConfirm, label = 'Borrar' }: { onConfirm: () => void; label?: string }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 3000)
    return () => clearTimeout(t)
  }, [armed])
  return (
    <button className="btn-danger" aria-label={label} onClick={() => (armed ? onConfirm() : setArmed(true))}>
      <Trash2 size={18} /> {armed && <span className="text-sm">¿Seguro?</span>}
    </button>
  )
}

/**
 * Interruptor (sí / no) grande y fácil de pulsar con el dedo. Se usa en vez de una casilla.
 * Accesible: es un botón con role="switch" y aria-checked, se activa con Espacio o Intro.
 */
export function Switch({ checked, onChange, label, offLabel, hint, showLabel = true, className = '' }: {
  checked: boolean
  onChange: (v: boolean) => void
  /** texto cuando está activado (se lee siempre, también si no se muestra) */
  label: string
  /** texto cuando está apagado (p. ej. "Pendiente"); si falta, se usa `label` */
  offLabel?: string
  /** texto pequeño debajo de la etiqueta */
  hint?: ReactNode
  showLabel?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={showLabel ? undefined : checked ? label : (offLabel ?? label)}
      onClick={() => onChange(!checked)}
      className={`group inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full text-left text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 ${className}`}
    >
      <span
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 shadow-inner ring-1 transition-colors duration-200 ${
          checked ? 'bg-emerald-500 ring-emerald-600/40' : 'bg-[#e9e3d8] ring-[#d6cdbd] dark:bg-slate-700 dark:ring-slate-600'
        }`}
      >
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full bg-white text-emerald-600 shadow-md transition-transform duration-200 ease-out group-active:scale-90 motion-reduce:transition-none ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        >
          {checked && <Check size={14} strokeWidth={3} />}
        </span>
      </span>
      {showLabel && (
        <span className="min-w-0">
          <span className={`block ${checked ? 'text-emerald-700 dark:text-emerald-300' : 'font-medium muted'}`}>{checked ? label : (offLabel ?? label)}</span>
          {hint && <span className="block font-normal muted">{hint}</span>}
        </span>
      )}
    </button>
  )
}

export interface ConfirmOptions {
  title: string
  /** qué va a pasar, con persona e importe */
  message: ReactNode
  confirmLabel?: string
  tone?: 'primary' | 'danger'
}

/**
 * Pide confirmación antes de una acción delicada (cobros, pagos, reembolsos).
 * `const [confirm, confirmUi] = useConfirm()`; pinta `confirmUi` y usa `if (await confirm({...}))`.
 * El botón Confirmar solo responde a la primera pulsación (evita el doble clic).
 */
export function useConfirm(): [(o: ConfirmOptions) => Promise<boolean>, ReactNode] {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null)
  const done = useRef(false)
  const confirm = useCallback(
    (o: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        done.current = false
        setState({ ...o, resolve })
      }),
    [],
  )
  const close = (v: boolean) => {
    if (done.current || !state) return
    done.current = true
    state.resolve(v)
    setState(null)
  }
  useEffect(() => {
    if (!state) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && close(false)
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })
  const ui = state
    ? createPortal(
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center" onClick={(e) => { e.stopPropagation(); close(false) }}>
          <div role="alertdialog" aria-modal="true" aria-label={state.title} className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-5 shadow-xl dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold">{state.title}</h2>
            <div className="text-sm">{state.message}</div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn-ghost min-h-11" onClick={() => close(false)}>Cancelar</button>
              <button type="button" autoFocus className={`${state.tone === 'danger' ? 'btn-danger justify-center' : 'btn-primary'} min-h-11`} onClick={() => close(true)}>
                {state.confirmLabel ?? 'Confirmar'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )
    : null
  return [confirm, ui]
}

/**
 * Aviso de "Hecho" con botón Deshacer durante unos segundos.
 * `const [notify, undoUi] = useUndo()`; tras la acción: `notify('Marcado como pagado', () => deshacer())`.
 */
export function useUndo(ms = 8000): [(text: string, undo: () => unknown) => void, ReactNode] {
  const [toast, setToast] = useState<{ text: string; undo: () => unknown; id: number } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), ms)
    return () => clearTimeout(t)
  }, [toast, ms])
  const notify = useCallback((text: string, undo: () => unknown) => {
    setBusy(false)
    setToast({ text, undo, id: Date.now() })
  }, [])
  const ui = toast
    ? createPortal(
        <div role="status" className="no-print fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[55] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-xl md:bottom-8 dark:bg-slate-700">
          <Check size={18} className="shrink-0 text-emerald-400" />
          <span className="min-w-0 flex-1">{toast.text}</span>
          <button
            type="button"
            disabled={busy}
            className="min-h-10 shrink-0 rounded-xl px-3 font-semibold text-amber-300 hover:bg-white/10 disabled:opacity-50"
            onClick={async () => {
              setBusy(true)
              await toast.undo()
              setToast(null)
            }}
          >
            Deshacer
          </button>
        </div>,
        document.body,
      )
    : null
  return [notify, ui]
}

/**
 * Barra de herramientas (mes, libreta, filtros) que en el ordenador se queda fija arriba al hacer scroll.
 * En el móvil ocuparía media pantalla, así que allí se queda en su sitio y se usa el botón de volver arriba.
 */
export function StickyBar({ children, className = '' }: { children: ReactNode; className?: string }) {
  const bar = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    // "pegada" = ya ha llegado arriba del todo y el contenido pasa por debajo (solo se nota en el ordenador)
    const h = () => setStuck(window.scrollY > 0 && (bar.current?.getBoundingClientRect().top ?? 1) <= 0.5)
    h()
    window.addEventListener('scroll', h, { passive: true })
    window.addEventListener('resize', h)
    return () => {
      window.removeEventListener('scroll', h)
      window.removeEventListener('resize', h)
    }
  }, [])
  return (
    <div
      ref={bar}
      className={`no-print md:sticky md:top-0 md:z-20 md:-mx-4 md:px-4 md:py-2 md:transition-shadow ${
        stuck ? 'md:rounded-b-2xl md:bg-paper/90 md:shadow-md md:ring-1 md:ring-[#e6dfd2] md:backdrop-blur-md md:dark:bg-slate-950/90 md:dark:ring-slate-800' : ''
      } ${className}`}
    >
      {children}
    </div>
  )
}

/** Flecha flotante para volver arriba en las pantallas largas. Aparece al bajar y se coloca encima del botón +. */
export function ScrollTopButton() {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const h = () => setShow(window.scrollY > 500)
    h()
    window.addEventListener('scroll', h, { passive: true })
    return () => window.removeEventListener('scroll', h)
  }, [])
  if (!show) return null
  return (
    <button
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="no-print fixed bottom-[calc(9.25rem+env(safe-area-inset-bottom))] right-[26px] z-40 flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-lg ring-1 ring-slate-200 backdrop-blur transition hover:bg-white active:scale-95 dark:bg-slate-800/95 dark:text-slate-100 dark:ring-slate-700 dark:hover:bg-slate-700 md:bottom-[6.25rem]"
      aria-label="Volver arriba"
      title="Volver arriba"
    >
      <ArrowUp size={20} />
    </button>
  )
}
