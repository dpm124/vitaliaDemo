import { useState } from 'react'
import { ChevronDown, Music } from 'lucide-react'
import { DeleteButton } from '../../../core/ui'
import { parseAmount, today } from '../../../core/format'
import { usualFees } from '../calc'
import { db } from '../db'
import { CrewList, FeeField } from './CrewList'
import { TagPicker } from './Tags'
import { tagDiff } from '../tags'
import { useStore } from '../store'
import type { EventItem } from '../types'

const fmt = (n: number) => (n ? String(n).replace('.', ',') : '')

/** Crear o editar un evento. Al crearlo puedes apuntar ya la señal y elegir los músicos con su cachet, todo de una vez. */
export function EventForm({ event, onDone, onDeleted }: { event?: EventItem; onDone: (id?: string) => void; onDeleted?: () => void }) {
  const { data, run } = useStore()
  const [name, setName] = useState(event?.name ?? '')
  const [date, setDate] = useState(event?.event_date ?? '')
  const [total, setTotal] = useState(event ? String(event.total).replace('.', ',') : '')
  const [deposit, setDeposit] = useState('')
  const [depositDate, setDepositDate] = useState(today())
  const [place, setPlace] = useState(event?.place ?? '')
  const [phone, setPhone] = useState(event?.phone ?? '')
  const [requirements, setRequirements] = useState(event?.requirements ?? '')
  const [note, setNote] = useState(event?.note ?? '')
  const [err, setErr] = useState('')
  const [tagIds, setTagIds] = useState<string[]>(() => (event ? data.event_tags.filter((l) => l.event_id === event.id).map((l) => l.tag_id) : []))
  const [crew, setCrew] = useState<Record<string, string>>({})
  const [more, setMore] = useState(!!(event && (event.place || event.phone || event.requirements || event.note)))
  const usual = usualFees(data.events, data.event_musicians)
  const toggle = (id: string) =>
    setCrew((c) => {
      const next = { ...c }
      if (id in next) delete next[id]
      else next[id] = fmt(usual.get(id) ?? 0)
      return next
    })

  async function save() {
    const n = name.trim()
    if (!n) return setErr('Ponle un nombre (por ejemplo, "Boda Ana y Luis").')
    const t = total.trim() ? parseAmount(total) : 0
    if (!Number.isFinite(t) || t < 0) return setErr('El total no es un número válido.')
    const d = deposit.trim() ? parseAmount(deposit) : 0
    if (!Number.isFinite(d) || d < 0) return setErr('La señal no es un número válido.')
    const fees = Object.entries(crew).map(([musician_id, v]) => ({ musician_id, fee: v.trim() ? parseAmount(v) : 0 }))
    if (fees.some((f) => !Number.isFinite(f.fee) || f.fee < 0)) return setErr('Revisa lo que pagas a los músicos.')
    const row = { name: n.slice(0, 80), event_date: date || null, total: Math.round(t * 100) / 100, place: place.trim().slice(0, 120), phone: phone.trim().slice(0, 30), requirements: requirements.trim().slice(0, 500), note: note.trim().slice(0, 500) }
    let id = event?.id
    const ok = await run(async () => {
      if (event) {
        await db.update('events', event.id, row)
        const diff = tagDiff(
          data.event_tags.filter((l) => l.event_id === event.id),
          tagIds.filter((t) => data.tags.some((x) => x.id === t)),
        )
        for (const r of diff.remove) await db.remove('event_tags', r)
        if (diff.add.length) await db.insert('event_tags', diff.add.map((tag_id) => ({ event_id: event.id, tag_id })))
        return
      }
      const [created] = await db.insert('events', [row])
      id = created.id
      if (tagIds.length) await db.insert('event_tags', tagIds.map((tag_id) => ({ event_id: created.id, tag_id })))
      if (fees.length) await db.insert('event_musicians', fees.map((f) => ({ event_id: created.id, musician_id: f.musician_id, fee: Math.round(f.fee * 100) / 100, paid_out: false })))
      if (d > 0) await db.insert('payments', [{ event_id: created.id, amount: Math.round(d * 100) / 100, date: depositDate || null, label: 'Señal', received: true }])
    })
    if (ok) onDone(id)
  }

  return (
    <div className="space-y-4">
      <label className="block">
        <span className="label">Evento o cliente</span>
        <input className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Boda Ana y Luis" autoFocus={!event} />
      </label>
      <div>
        <span className="label">Etiquetas (tipo de evento)</span>
        <TagPicker selected={tagIds} onChange={setTagIds} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">Total a cobrar (€)</span>
          <input className="input" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="700" />
        </label>
        <label className="block">
          <span className="label">Fecha del evento</span>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      {!event && (
        <div className="grid grid-cols-2 gap-3 rounded-2xl bg-pink-50 p-3 dark:bg-pink-950/30">
          <label className="block">
            <span className="label">Señal ya cobrada (opcional)</span>
            <input className="input bg-white dark:bg-slate-800" inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} placeholder="200" />
          </label>
          <label className="block">
            <span className="label">Cuándo te la pagaron</span>
            <input className="input bg-white dark:bg-slate-800" type="date" value={depositDate} onChange={(e) => setDepositDate(e.target.value)} />
          </label>
        </div>
      )}
      {!event && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Music size={16} /> Músicos <span className="font-normal muted">(opcional)</span>
          </div>
          <CrewList
            musicians={data.musicians}
            isSelected={(id) => id in crew}
            onToggle={toggle}
            feeSlot={(id) => <FeeField label="Lo que le pagas" value={crew[id] ?? ''} onChange={(v) => setCrew((c) => ({ ...c, [id]: v }))} />}
            onCreate={async (n) => {
              let id = ''
              await run(async () => {
                const [m] = await db.insert('musicians', [{ name: n, instruments: '', origin: '', phone: '', note: '' }])
                id = m.id
              })
              if (id) setCrew((c) => ({ ...c, [id]: '' }))
            }}
          />
        </div>
      )}
      {more ? (
        <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="label">Lugar</span>
            <input className="input" value={place} maxLength={120} onChange={(e) => setPlace(e.target.value)} placeholder="Finca El Olivar, Toledo" />
          </label>
          <label className="block">
            <span className="label">Teléfono</span>
            <input className="input" type="tel" value={phone} maxLength={30} onChange={(e) => setPhone(e.target.value)} placeholder="600 123 456" />
          </label>
        </div>
        <label className="block">
          <span className="label">Otros requisitos</span>
          <textarea className="input min-h-16" value={requirements} maxLength={500} onChange={(e) => setRequirements(e.target.value)} placeholder="Canciones, horarios, vestuario, equipo de sonido…" />
        </label>
        <label className="block">
          <span className="label">Notas</span>
          <textarea className="input min-h-14" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Cualquier otra cosa" />
        </label>
        </div>
      ) : (
        <button className="flex w-full items-center justify-between rounded-xl bg-slate-100 px-3 py-2.5 text-sm font-medium dark:bg-slate-800" onClick={() => setMore(true)}>
          Lugar, teléfono, requisitos y notas
          <ChevronDown size={18} />
        </button>
      )}
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex gap-2">
        {event && <DeleteButton label="Borrar evento" onConfirm={() => run(() => db.remove('events', event.id)).then((ok) => ok && onDeleted?.())} />}
        <button className="btn-primary flex-1" onClick={save}>
          Guardar
        </button>
      </div>
    </div>
  )
}
