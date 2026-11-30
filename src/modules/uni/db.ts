import { createRepo, localCascade } from '../../core/repo'
import { backend } from '../../core/backend'
import type { Settings, TableName, Tables } from './types'

export const DEFAULT_SETTINGS: Settings = { pass_mark: 5 }

const repo = createRepo<Tables>('uni_')

/** Acceso a datos del módulo Uni (tablas uni_*) */
export const db = {
  list: repo.list,
  update: repo.update,
  insert<T extends TableName>(t: T, rows: Omit<Tables[T], 'id'>[]) {
    return repo.insert(t, rows)
  },
  async remove(t: TableName, id: string) {
    await repo.remove(t, id)
    if (backend.cascades || t !== 'subjects') return // la base de datos del proveedor ya borra en cascada
    for (const child of ['classes', 'tasks', 'grade_parts', 'plan'] as const) await localCascade.removeWhere(repo, child, (r) => r.subject_id === id)
  },
  getSettings: () => repo.getDoc<Settings>('settings', DEFAULT_SETTINGS),
  saveSettings: (s: Settings) => repo.setDoc('settings', { pass_mark: s.pass_mark }),
}
