import { createRepo, localCascade } from '../../core/repo'
import { backend } from '../../core/backend'
import type { ExportKey, Settings, TableName, Tables } from './types'

export const DEFAULT_SETTINGS: Settings = { water_glass_ml: 600, water_goal: 5 }

const repo = createRepo<Tables>('health_')

/** Tablas con una fila por día: guardar otra vez el mismo día la sustituye */
const ONE_PER_DAY: Partial<Record<TableName, string>> = { daily: 'user_id,date', weights: 'user_id,date' }

/** Acceso a datos del módulo Salud (tablas health_*) */
export const db = {
  list: repo.list,
  update: repo.update,
  insert<T extends TableName>(t: T, rows: Omit<Tables[T], 'id'>[]) {
    return repo.insert(t, rows, ONE_PER_DAY[t])
  },
  async remove(t: TableName, id: string) {
    await repo.remove(t, id)
    if (backend.cascades) return // la base de datos del proveedor ya borra en cascada
    if (t === 'sessions') await localCascade.removeWhere(repo, 'sets', (r) => r.session_id === id)
    if (t === 'exercises') await localCascade.removeWhere(repo, 'sets', (r) => r.exercise_id === id)
  },
  /** El entreno de ese día: lo crea si no existe y, si existe, lo devuelve sin tocar su nota. Nunca crea dos. */
  async sessionFor(date: string): Promise<string> {
    const rows = await repo.insert('sessions', [{ date } as Omit<Tables['sessions'], 'id'>], 'user_id,date')
    return rows[0].id
  },
  getSettings: () => repo.getDoc<Settings>('settings', DEFAULT_SETTINGS),
  saveSettings: (s: Settings) => repo.setDoc('settings', { water_glass_ml: s.water_glass_ml, water_goal: s.water_goal }),
  getExportKey: () => repo.getDoc<ExportKey>('export', { token_hash: null, last_used_at: null }),
  /** Guarda la huella de la clave nueva (o null para desactivarla) */
  setExportKey: (token_hash: string | null) => repo.setDoc('export', { token_hash }),
}
