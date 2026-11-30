import { X } from 'lucide-react'
import { money } from '../../../core/format'
import type { Money, Status } from '../calc'

/** Colores del módulo: vino (lo cobrado) y rosa clarito (lo pendiente) */
export const WINE = '#9f1239'
export const PINK = '#f472b6'
export const BLUSH = '#fbcfe8'

/** Barra de dos tonos: cobrado en vino, pendiente en rosa clarito */
export function PaidBar({ m, className = 'h-2.5' }: { m: Money; className?: string }) {
  const pct = m.expected > 0 ? Math.min(100, (m.paid / m.expected) * 100) : 0
  return (
    <div className={`w-full overflow-hidden rounded-full ${className}`} style={{ background: BLUSH }} role="img" aria-label={`Cobrado ${money(m.paid)} de ${money(m.expected)}`}>
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: WINE }} />
    </div>
  )
}

const PILL: Record<Status, { text: string; cls: string }> = {
  paid: { text: 'Pagado', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
  pending: { text: 'Pendiente', cls: 'bg-pink-100 text-pink-800 dark:bg-pink-950/60 dark:text-pink-300' },
  late: { text: 'Ya pasó, falta cobrar', cls: 'bg-rose-600 text-white' },
}
export function StatusPill({ s }: { s: Status }) {
  return <span className={`chip shrink-0 px-2 py-0.5 text-xs ${PILL[s].cls}`}>{PILL[s].text}</span>
}

export function ErrorBanner({ error, onClose }: { error: string | null; onClose: () => void }) {
  if (!error) return null
  const text = /fetch|network/i.test(error) ? 'Sin conexión. Inténtalo de nuevo.' : /relation .*evt_|evt_.* does not exist|schema cache/i.test(error) ? 'Falta crear las tablas de Eventos en Supabase (supabase/events.sql).' : error
  return (
    <div className="mb-3 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" role="alert">
      <span className="flex-1">{text}</span>
      <button onClick={onClose} aria-label="Cerrar aviso">
        <X size={16} />
      </button>
    </div>
  )
}
