import { useEffect, useState } from 'react'
import { Minus, Plus, X } from 'lucide-react'
import { num, round } from '../calc'
import type { Mode } from '../types'

/**
 * Color fijo por grupo muscular (siempre acompaña al nombre, nunca va solo).
 * El color sigue al grupo: filtrar no cambia los colores.
 */
const MUSCLE_COLORS: Record<string, string> = {
  pecho: '#ec4647',
  espalda: '#257de0',
  pierna: '#008a17',
  hombros: '#f2a600',
  brazo: '#6a4ce2',
  bíceps: '#6a4ce2',
  tríceps: '#ee7fac',
  abdomen: '#00b894',
  core: '#00b894',
  glúteo: '#f47230',
}
const EXTRA = ['#00b894', '#f47230', '#64748b']

export function muscleColor(m: string): string {
  const k = m.trim().toLowerCase()
  if (MUSCLE_COLORS[k]) return MUSCLE_COLORS[k]
  let h = 0
  for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return EXTRA[h % EXTRA.length]
}

export function MuscleTag({ muscle }: { muscle: string }) {
  if (!muscle) return null
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium muted">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: muscleColor(muscle) }} />
      {muscle}
    </span>
  )
}

/** Botones − / + grandes con el número en medio (también se puede escribir) */
export function Stepper({ value, onChange, step, label, suffix }: { value: number; onChange: (v: number) => void; step: number; label: string; suffix?: string }) {
  const [text, setText] = useState(num(value))
  // si el valor cambia desde fuera (botones, otra serie), se actualiza el texto
  const [shown, setShown] = useState(value)
  if (shown !== value) {
    setShown(value)
    setText(num(value))
  }
  const set = (v: number) => onChange(Math.max(0, round(v)))
  return (
    <div className="min-w-0 flex-1">
      <div className="mb-1 text-center text-[11px] font-medium uppercase tracking-wide muted">{label}</div>
      <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800">
        <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl active:bg-slate-200 dark:active:bg-slate-700" onClick={() => set(value - step)} aria-label={`Menos ${label}`}>
          <Minus size={18} />
        </button>
        <input
          className="w-full min-w-0 bg-transparent text-center text-lg font-semibold tabular-nums outline-hidden"
          inputMode="decimal"
          value={text}
          aria-label={label}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            setText(e.target.value)
            const n = Number(e.target.value.replace(',', '.'))
            if (e.target.value.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 1000) onChange(round(n))
          }}
          onBlur={() => setText(num(value))}
        />
        {suffix && <span className="-ml-1 mr-1 text-xs muted">{suffix}</span>}
        <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl active:bg-slate-200 dark:active:bg-slate-700" onClick={() => set(value + step)} aria-label={`Más ${label}`}>
          <Plus size={18} />
        </button>
      </div>
    </div>
  )
}

/** Los dos contadores de una serie: peso (o ayuda) y repeticiones */
export function SetSteppers({ mode, step, reps, weight, onChange }: { mode: Mode; step: number; reps: number; weight: number | null; onChange: (v: { reps: number; weight: number | null }) => void }) {
  return (
    <div className="flex gap-2">
      {mode !== 'reps' && (
        <Stepper label={mode === 'assisted' ? 'Ayuda' : 'Peso'} suffix="kg" step={step} value={weight ?? 0} onChange={(w) => onChange({ reps, weight: w })} />
      )}
      <Stepper label="Reps" step={1} value={reps} onChange={(r) => onChange({ reps: Math.round(r), weight })} />
    </div>
  )
}

export function ErrorBanner({ error, onClose }: { error: string | null; onClose: () => void }) {
  if (!error) return null
  return (
    <div className="mb-3 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" role="alert">
      <span className="flex-1">{friendly(error)}</span>
      <button onClick={onClose} aria-label="Cerrar aviso">
        <X size={16} />
      </button>
    </div>
  )
}

/** Mensajes de la base de datos que el usuario puede entender */
export function friendly(msg: string): string {
  if (/health_exercises_user_name|duplicate key.*name/i.test(msg)) return 'Ya tienes un ejercicio con ese nombre.'
  if (/duplicate key/i.test(msg)) return 'Eso ya estaba guardado. Recarga la página si no lo ves.'
  if (/check constraint|violates/i.test(msg)) return 'Algún valor está fuera de rango. Revisa los números.'
  if (/fetch|network/i.test(msg)) return 'No hay conexión. Inténtalo de nuevo.'
  return msg
}

/** Aviso flotante que se va solo (récords, guardados…) */
export function Toast({ text }: { text: string | null }) {
  if (!text) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center px-4 md:bottom-8" role="status">
      <div className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-lg dark:bg-white dark:text-slate-900">{text}</div>
    </div>
  )
}

export function useToast(): [string | null, (t: string) => void] {
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    if (!text) return
    const t = setTimeout(() => setText(null), 2500)
    return () => clearTimeout(t)
  }, [text])
  return [text, setText]
}
