import { createRepo, localCascade } from '../../core/repo'
import { backend } from '../../core/backend'
import type { TableName, Tables } from './types'

const repo = createRepo<Tables>('evt_')

/** Acceso a datos del módulo Eventos (tablas evt_*) */
export const db = {
  list: repo.list,
  update: repo.update,
  /** Las columnas del paso a Economía y de gastos fijos no se envían al crear si no hacen falta: así crear funciona aunque aún no existan */
  insert<T extends TableName>(t: T, rows: Omit<Tables[T], 'id' | 'econ_tx_id' | 'econ_amount' | 'recurring_id' | 'avatar' | 'updated_at'>[]) {
    return repo.insert(t, rows as Omit<Tables[T], 'id'>[])
  },
  async remove(t: TableName, id: string) {
    await repo.remove(t, id)
    if (backend.cascades) return // la base de datos del proveedor ya borra en cascada
    if (t === 'events') {
      await localCascade.removeWhere(repo, 'payments', (r) => r.event_id === id)
      await localCascade.removeWhere(repo, 'event_musicians', (r) => r.event_id === id)
      await localCascade.removeWhere(repo, 'expenses', (r) => r.event_id === id)
      await localCascade.removeWhere(repo, 'event_tags', (r) => r.event_id === id)
      await localCascade.removeWhere(repo, 'event_songs', (r) => r.event_id === id)
      for (const d of await repo.list('documents')) if (d.event_id === id) await repo.update('documents', d.id, { event_id: null })
    }
    if (t === 'recurring') for (const r of await repo.list('expenses')) if (r.recurring_id === id) await repo.update('expenses', r.id, { recurring_id: null })
    if (t === 'tags') await localCascade.removeWhere(repo, 'event_tags', (r) => r.tag_id === id)
    if (t === 'song_folders') for (const x of await repo.list('songs')) if (x.folder_id === id) await repo.update('songs', x.id, { folder_id: null })
    if (t === 'songs') await localCascade.removeWhere(repo, 'event_songs', (r) => r.song_id === id)
    if (t === 'musicians') await localCascade.removeWhere(repo, 'event_musicians', (r) => r.musician_id === id)
  },
}
