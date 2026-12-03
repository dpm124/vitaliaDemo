import { db } from './db'
import { header } from '../../core/download'
import type { Data } from './store'

/**
 * Formato de copia de seguridad / importación (JSON).
 * Los ids son libres (texto): al importar se crean filas nuevas y se reasignan las referencias.
 * Las categorías y economías se reutilizan si ya existe una con el mismo nombre (y tipo).
 */
export type Backup = Partial<Omit<Data, 'settings' | 'billsMissing' | 'returnsMissing' | 'movesMissing'>> & { settings?: Data['settings']; version?: number }

/** Copia completa del módulo (formato en docs/descargar-datos.md) */
export function exportData(d: Data) {
  const { billsMissing: _, returnsMissing: __, movesMissing: ___, ...rest } = d
  return { ...header('economy'), ...rest }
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
  // ids nuevos de los movimientos, para mantener el enlace de las listas de cobro con sus gastos
  const txIds = new Map<string, string>()
  const oldIds = (b.transactions ?? []).filter((t) => eco.has(t.economy_id)).map((t) => t.id)
  for (let i = 0; i < txs.length; i += 500) {
    const made = await db.insert('transactions', txs.slice(i, i + 500))
    made.forEach((t, k) => txIds.set(oldIds[i + k], t.id))
  }

  // los pagos asignados a cada gasto apuntan a ids de movimientos: se cambian por los nuevos
  for (const t of b.transactions ?? []) {
    if (!t.owed_split?.some((x) => x.paid_by?.length) || !txIds.has(t.id)) continue
    const owed_split = t.owed_split.map((x) => ({ ...x, paid_by: (x.paid_by ?? []).filter((p) => txIds.has(p.tx)).map((p) => ({ ...p, tx: txIds.get(p.tx)! })) }))
    await db.update('transactions', txIds.get(t.id)!, { owed_split })
  }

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
  // traspasos y rendimientos de Patrimonio, con sus cuentas e ingreso enlazado ya con los ids nuevos
  const re = (id: string | null) => (id ? (pos.get(id) ?? null) : null)
  const moves = (b.wealth_moves ?? [])
    .filter((m) => (!m.from_position_id || pos.has(m.from_position_id)) && (!m.to_position_id || pos.has(m.to_position_id)))
    .map(({ id: _id, ...m }) => ({ ...m, from_position_id: re(m.from_position_id), to_position_id: re(m.to_position_id), tx_id: m.tx_id ? (txIds.get(m.tx_id) ?? null) : null }))
  if (moves.length) await db.insert('wealth_moves', moves)
  const bills = new Map<string, string>()
  for (const x of b.bills ?? []) {
    const { id, ...rest } = x
    // el enlace con su ingreso no se conserva: los movimientos se importan con ids nuevos
    bills.set(id, (await db.insert('bills', [{ ...rest, tx_id: null }]))[0].id)
  }
  const items = (b.bill_items ?? [])
    .filter((i) => bills.has(i.bill_id))
    .map(({ id: _id, tx_id, ...i }) => ({ ...i, bill_id: bills.get(i.bill_id)!, ...(tx_id && txIds.has(tx_id) ? { tx_id: txIds.get(tx_id)! } : {}) }))
  if (items.length) await db.insert('bill_items', items)
  // devoluciones: se mantiene el enlace con su gasto si se ha importado; si no, quedan sueltas
  const rets = (b.returns ?? [])
    .filter((r) => eco.has(r.economy_id))
    .map(({ id: _id, ...r }) => ({ ...r, economy_id: eco.get(r.economy_id)!, tx_id: r.tx_id ? (txIds.get(r.tx_id) ?? null) : null }))
  if (rets.length) await db.insert('returns', rets)
  if (b.settings) await db.saveSettings({ ...current.settings, ...b.settings })
  return { transactions: txs.length, entities: ent.size, positions: pos.size }
}
