import { db } from './db'
import { header } from '../../core/download'
import type { Data } from './store'

/**
 * Formato de copia de seguridad / importación (JSON).
 * Los ids son libres (texto): al importar se crean filas nuevas y se reasignan las referencias.
 * Las categorías y economías se reutilizan si ya existe una con el mismo nombre (y tipo).
 */
export type Backup = Partial<Omit<Data, 'settings'>> & { settings?: Data['settings']; version?: number }

/** Copia completa del módulo (formato en docs/descargar-datos.md) */
export function exportData(d: Data) {
  return { ...header('economy'), ...d }
}

export async function importData(b: Backup, current: Data) {
  const eco = new Map<string, string>()
  const cat = new Map<string, string>()
  const rec = new Map<string, string>()
  const ent = new Map<string, string>()
  const pos = new Map<string, string>()

  for (const e of b.economies ?? []) {
    const found = current.economies.find((x) => x.name.toLowerCase() === e.name.toLowerCase())
    if (found) eco.set(e.id, found.id)
    else {
      const { id, ...rest } = e
      eco.set(id, (await db.insert('economies', [rest]))[0].id)
    }
  }
  for (const c of b.categories ?? []) {
    const found = current.categories.find((x) => x.kind === c.kind && x.name.toLowerCase() === c.name.toLowerCase())
    if (found) cat.set(c.id, found.id)
    else {
      const { id, ...rest } = c
      cat.set(id, (await db.insert('categories', [rest]))[0].id)
    }
  }
  for (const r of b.recurring ?? []) {
    const { id, ...rest } = r
    if (!eco.has(r.economy_id)) continue
    const row = { ...rest, economy_id: eco.get(r.economy_id)!, category_id: r.category_id ? (cat.get(r.category_id) ?? null) : null }
    rec.set(id, (await db.insert('recurring', [row]))[0].id)
  }
  const txs = (b.transactions ?? [])
    .filter((t) => eco.has(t.economy_id))
    .map(({ id: _id, ...t }) => ({
      ...t,
      economy_id: eco.get(t.economy_id)!,
      category_id: t.category_id ? (cat.get(t.category_id) ?? null) : null,
      recurring_id: t.recurring_id ? (rec.get(t.recurring_id) ?? null) : null,
    }))
  for (let i = 0; i < txs.length; i += 500) await db.insert('transactions', txs.slice(i, i + 500))

  for (const e of b.entities ?? []) {
    const { id, ...rest } = e
    ent.set(id, (await db.insert('entities', [rest]))[0].id)
  }
  for (const p of b.positions ?? []) {
    const { id, ...rest } = p
    if (!ent.has(p.entity_id)) continue
    pos.set(id, (await db.insert('positions', [{ ...rest, entity_id: ent.get(p.entity_id)! }]))[0].id)
  }
  const snaps = (b.snapshots ?? []).filter((s) => pos.has(s.position_id)).map(({ id: _id, ...s }) => ({ ...s, position_id: pos.get(s.position_id)! }))
  if (snaps.length) await db.insert('snapshots', snaps)
  if (b.settings) await db.saveSettings({ ...current.settings, ...b.settings })
  return { transactions: txs.length, entities: ent.size, positions: pos.size }
}
