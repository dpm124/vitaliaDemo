import { useNavigate } from 'react-router-dom'
import { today } from '../../core/format'
import { dataFromEvent, docTitle, emptyData, nextNumber } from './docs'
import { db } from './db'
import { useStore } from './store'
import type { DocKind } from './types'

/** Crea un documento (relleno con los datos del evento si lo hay) y abre el editor: un solo toque */
export function useCreateDoc() {
  const { data, run } = useStore()
  const nav = useNavigate()
  return async (kind: DocKind, eventId?: string) => {
    const t = today()
    const e = eventId ? data.events.find((x) => x.id === eventId) : undefined
    const last = data.documents[0]?.data
    const d = e ? dataFromEvent(kind, e, data.payments, data.profile, t, last) : emptyData(kind, t, data.profile, last)
    let id = ''
    const ok = await run(async () => {
      const [created] = await db.insert('documents', [{ event_id: e?.id ?? null, kind, number: nextNumber(data.documents, t.slice(0, 4)), title: docTitle(kind, d), data: d }])
      id = created.id
    })
    if (ok && id) nav(`/eventos/documento/${id}`)
  }
}
