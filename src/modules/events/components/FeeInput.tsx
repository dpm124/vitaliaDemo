import { useState } from 'react'
import { parseAmount } from '../../../core/format'
import { db } from '../db'
import { useStore } from '../store'
import type { EventMusician } from '../types'

/** Lo que le pagas a un músico por el evento; se guarda al salir del campo */
export function FeeInput({ link }: { link: EventMusician }) {
  const { run } = useStore()
  const shown = link.fee ? String(link.fee).replace('.', ',') : ''
  const [v, setV] = useState(shown)
  const [last, setLast] = useState(shown)
  // si cambia desde fuera (recarga), mostramos el valor nuevo
  if (shown !== last) {
    setLast(shown)
    setV(shown)
  }

  function commit() {
    const n = v.trim() ? parseAmount(v) : 0
    if (!Number.isFinite(n) || n < 0) return setV(shown)
    const fee = Math.round(n * 100) / 100
    if (fee !== Number(link.fee)) run(() => db.update('event_musicians', link.id, { fee }))
  }

  return (
    <label className="flex w-28 shrink-0 items-center gap-1 rounded-xl bg-slate-100 px-2.5 dark:bg-slate-800">
      <input
        className="w-full bg-transparent py-2 text-right tabular-nums outline-hidden"
        inputMode="decimal"
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        placeholder="0"
        aria-label="Lo que le pagas"
      />
      <span className="text-sm muted">€</span>
    </label>
  )
}
