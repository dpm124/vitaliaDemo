import type { ModuleBackup } from '../../core/download'
import { exportData } from './importExport'
import { loadAll, type Data } from './store'
import { POSITION_TYPES } from './types'

const KIND = { income: 'Ingreso', expense: 'Gasto' } as const

/** Descarga de los datos de Economía: copia completa (se puede importar) y hoja de cálculo */
export const economyBackup: ModuleBackup = {
  file: 'economia',
  load: async () => exportData(await loadAll()),
  sheets(raw) {
    const d = raw as unknown as Data
    const eco = new Map(d.economies.map((e) => [e.id, e.name]))
    const cat = new Map(d.categories.map((c) => [c.id, c.name]))
    const ent = new Map(d.entities.map((e) => [e.id, e.name]))
    const pos = new Map(d.positions.map((p) => [p.id, p]))
    const byDate = <T extends { date: string }>(r: T[]) => [...r].sort((a, b) => b.date.localeCompare(a.date))
    return [
      {
        name: 'Movimientos',
        columns: ['Fecha', 'Libreta', 'Tipo', 'Categoría', 'Concepto', 'Importe (€)', 'Fijo', 'Pago de deuda'],
        rows: byDate(d.transactions).map((t) => [t.date, eco.get(t.economy_id), KIND[t.kind], t.category_id ? cat.get(t.category_id) : '', t.description, Number(t.amount), t.is_fixed, t.is_debt_payment === true]),
      },
      {
        name: 'Fijos cada mes',
        columns: ['Libreta', 'Tipo', 'Categoría', 'Concepto', 'Importe (€)', 'Día', 'Desde', 'Hasta', 'Activo'],
        rows: d.recurring.map((r) => [eco.get(r.economy_id), KIND[r.kind], r.category_id ? cat.get(r.category_id) : '', r.description, Number(r.amount), r.day, r.start_month, r.end_month, r.active]),
      },
      {
        name: 'Patrimonio',
        columns: ['Entidad', 'Posición', 'Tipo', 'Saldo (€)', 'Actualizado', 'Notas'],
        rows: d.positions.map((p) => [ent.get(p.entity_id), p.label, POSITION_TYPES[p.type]?.label ?? p.type, Number(p.balance), p.updated_at?.slice(0, 10), p.notes]),
      },
      {
        name: 'Historial de saldos',
        columns: ['Fecha', 'Entidad', 'Posición', 'Saldo (€)'],
        rows: byDate(d.snapshots).map((s) => {
          const p = pos.get(s.position_id)
          return [s.date, p ? ent.get(p.entity_id) : '', p?.label, Number(s.balance)]
        }),
      },
      { name: 'Libretas', columns: ['Nombre', 'La paga otra persona', 'Quién'], rows: d.economies.map((e) => [e.name, e.settlement, e.settlement_label]) },
      { name: 'Categorías', columns: ['Nombre', 'Tipo', 'Icono', 'Archivada'], rows: d.categories.map((c) => [c.name, KIND[c.kind], c.icon, c.archived]) },
    ]
  },
}
