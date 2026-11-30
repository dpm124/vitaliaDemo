import { createRepo, localCascade } from '../../core/repo'
import { backend } from '../../core/backend'
import type { Settings, TableName, Tables } from './types'

export const DEFAULT_SETTINGS: Settings = {
  savings_mode: 'fixed',
  savings_value: 0,
  invest_mode: 'fixed',
  invest_value: 0,
  currency: 'EUR',
}

const repo = createRepo<Tables>('econ_')

/** Acceso a datos del módulo de economía (tablas econ_*) */
export const db = {
  list: repo.list,
  update: repo.update,
  insert<T extends TableName>(t: T, rows: Omit<Tables[T], 'id'>[]) {
    return repo.insert(t, rows, t === 'snapshots' ? 'position_id,date' : undefined)
  },
  async remove(t: TableName, id: string) {
    await repo.remove(t, id)
    if (backend.cascades) return // la base de datos del proveedor ya borra en cascada
    if (t === 'economies') {
      await localCascade.removeWhere(repo, 'transactions', (r) => r.economy_id === id)
      await localCascade.removeWhere(repo, 'recurring', (r) => r.economy_id === id)
    }
    if (t === 'entities') {
      const gone = new Set((await repo.list('positions')).filter((p) => p.entity_id === id).map((p) => p.id))
      await localCascade.removeWhere(repo, 'positions', (r) => r.entity_id === id)
      await localCascade.removeWhere(repo, 'snapshots', (r) => gone.has(r.position_id))
    }
    if (t === 'positions') await localCascade.removeWhere(repo, 'snapshots', (r) => r.position_id === id)
    if (t === 'categories')
      for (const c of ['transactions', 'recurring'] as const)
        for (const r of await repo.list(c)) if (r.category_id === id) await repo.update(c, r.id, { category_id: null })
    if (t === 'recurring')
      for (const r of await repo.list('transactions')) if (r.recurring_id === id) await repo.update('transactions', r.id, { recurring_id: null })
  },
  getSettings: () => repo.getDoc<Settings>('settings', DEFAULT_SETTINGS),
  saveSettings: (s: Settings) => repo.setDoc('settings', s),
}
