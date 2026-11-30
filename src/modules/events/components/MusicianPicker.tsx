import { useState } from 'react'
import { parseAmount } from '../../../core/format'
import { usualFees } from '../calc'
import { db } from '../db'
import { useStore } from '../store'
import { CrewList, FeeField } from './CrewList'

const fmt = (n: number) => (n ? String(n).replace('.', ',') : '')

/** Elegir los músicos de un evento ya creado: se guarda al tocar y el cachet se pone solo con lo que sueles pagarle */
export function MusicianPicker({ eventId }: { eventId: string }) {
  const { data, run } = useStore()
  const links = new Map(data.event_musicians.filter((x) => x.event_id === eventId).map((x) => [x.musician_id, x]))
  const usual = usualFees(data.events, data.event_musicians)
  const [fees, setFees] = useState<Record<string, string>>({})

  const add = (musicianId: string) => db.insert('event_musicians', [{ event_id: eventId, musician_id: musicianId, fee: usual.get(musicianId) ?? 0, paid_out: false }])

  function commit(musicianId: string) {
    const link = links.get(musicianId)
    const v = fees[musicianId]
    if (!link || v === undefined) return
    const n = v.trim() ? parseAmount(v) : 0
    if (!Number.isFinite(n) || n < 0) return setFees((f) => ({ ...f, [musicianId]: fmt(Number(link.fee)) }))
    const fee = Math.round(n * 100) / 100
    if (fee !== Number(link.fee)) run(() => db.update('event_musicians', link.id, { fee }))
  }

  return (
    <div className="space-y-3">
      <p className="text-sm muted">Toca para elegir quién va y otra vez para quitarlo. Al lado pones lo que le pagas (se rellena con lo que le pagaste la última vez).</p>
      <CrewList
        musicians={data.musicians}
        isSelected={(id) => links.has(id)}
        onToggle={(id) => {
          const link = links.get(id)
          run(() => (link ? db.remove('event_musicians', link.id) : add(id)))
        }}
        feeSlot={(id) => <FeeField label="Lo que le pagas" value={fees[id] ?? fmt(Number(links.get(id)?.fee ?? 0))} onChange={(v) => setFees((f) => ({ ...f, [id]: v }))} onBlur={() => commit(id)} />}
        onCreate={async (name) => {
          await run(async () => {
            const [m] = await db.insert('musicians', [{ name, instruments: '', origin: '', phone: '', note: '' }])
            await add(m.id)
          })
        }}
      />
    </div>
  )
}
