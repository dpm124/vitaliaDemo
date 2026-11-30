import { useState, type ReactNode } from 'react'
import { Check, Plus, Search } from 'lucide-react'
import type { Musician } from '../types'
import { Avatar } from './Avatar'

/**
 * Lista para elegir músicos con un toque. El buscador sirve también para dar de alta:
 * si escribes un nombre que no existe, aparece «Añadir» y queda elegido.
 */
export function CrewList({
  musicians,
  isSelected,
  onToggle,
  feeSlot,
  onCreate,
}: {
  musicians: Musician[]
  isSelected: (id: string) => boolean
  onToggle: (id: string) => void
  feeSlot: (id: string) => ReactNode
  onCreate: (name: string) => Promise<void>
}) {
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const term = q.trim().toLowerCase()
  const shown = term ? musicians.filter((m) => `${m.name} ${m.instruments}`.toLowerCase().includes(term)) : musicians
  const exact = musicians.some((m) => m.name.trim().toLowerCase() === term)
  // los elegidos arriba, para ver de un vistazo quién va
  const sorted = [...shown].sort((a, b) => Number(isSelected(b.id)) - Number(isSelected(a.id)))

  async function create() {
    if (!term || busy) return
    setBusy(true)
    await onCreate(q.trim().slice(0, 80))
    setBusy(false)
    setQ('')
  }

  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 dark:bg-slate-800">
        <Search size={16} className="shrink-0 muted" />
        <input
          className="w-full bg-transparent py-2.5 outline-hidden"
          value={q}
          maxLength={80}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (sorted.length === 1 && !isSelected(sorted[0].id) ? (onToggle(sorted[0].id), setQ('')) : !exact && create())}
          placeholder={musicians.length ? 'Buscar o añadir músico' : 'Nombre del primer músico'}
          aria-label="Buscar o añadir músico"
        />
      </label>
      {term && !exact && (
        <button className="flex w-full items-center gap-3 rounded-xl bg-pink-50 px-3 py-2.5 text-left font-medium text-indigo-700 dark:bg-pink-950/30 dark:text-indigo-300" onClick={create} disabled={busy}>
          <Plus size={18} /> Añadir «{q.trim()}» y elegirlo
        </button>
      )}
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {sorted.map((m) => {
          const on = isSelected(m.id)
          return (
            <div key={m.id} className="flex items-center gap-2 py-1.5">
              <button className="flex min-w-0 flex-1 items-center gap-3 py-1 text-left" aria-pressed={on} onClick={() => onToggle(m.id)}>
                <span className="relative shrink-0">
                  <Avatar code={m.avatar} name={m.name} instruments={m.instruments} size={40} className={on ? 'ring-2 ring-indigo-600' : 'opacity-80'} />
                  <span className={`absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white dark:border-slate-900 ${on ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-700'}`}>{on && <Check size={12} strokeWidth={3} />}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{m.name}</span>
                  <span className="block truncate text-xs muted">{[m.instruments, m.origin].filter(Boolean).join(' · ') || ' '}</span>
                </span>
              </button>
              {on && feeSlot(m.id)}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Campo de cachet compacto (controlado) */
export function FeeField({ value, onChange, onBlur, label }: { value: string; onChange: (v: string) => void; onBlur?: () => void; label: string }) {
  return (
    <label className="flex w-24 shrink-0 items-center gap-1 rounded-xl bg-slate-100 px-2.5 dark:bg-slate-800">
      <input
        className="w-full bg-transparent py-2 text-right tabular-nums outline-hidden"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        placeholder="0"
        aria-label={label}
      />
      <span className="text-sm muted">€</span>
    </label>
  )
}
