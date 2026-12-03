import type { ModuleBackup } from '../../core/download'
import { exportData } from './importExport'
import { loadAll, type Data } from './store'
import { POSITION_TYPES, RETURN_STATUS } from './types'
import { accounts, sharesOf } from './owed'
import { isInvestment, positionPerf, safeYields } from './wealth'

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
        columns: ['Fecha', 'Libreta', 'Tipo', 'Categoría', 'Concepto', 'Importe (€)', 'Fijo', 'Pago de deuda', 'Nota', 'Te deben o te devuelven (€)', 'Quién'],
        rows: byDate(d.transactions).map((t) => [t.date, eco.get(t.economy_id), KIND[t.kind], t.category_id ? cat.get(t.category_id) : '', t.description, Number(t.amount), t.is_fixed, t.is_debt_payment === true, t.notes ?? '', Number(t.owed_amount) || 0, t.kind === 'income' ? (t.owed_by ?? '') : sharesOf(t).map((x) => `${x.person || 'Sin nombre'} ${Number(x.amount)} €${x.paid_at ? ' (pagado)' : ''}`).join(', ')]),
      },
      {
        name: 'Fijos cada mes',
        columns: ['Libreta', 'Tipo', 'Categoría', 'Concepto', 'Importe (€)', 'Día', 'Desde', 'Hasta', 'Activo'],
        rows: d.recurring.map((r) => [eco.get(r.economy_id), KIND[r.kind], r.category_id ? cat.get(r.category_id) : '', r.description, Number(r.amount), r.day, r.start_month, r.end_month, r.active]),
      },
      {
        name: 'Patrimonio',
        columns: ['Entidad', 'Posición', 'Tipo', 'Saldo (€)', 'Actualizado', 'Has metido (€)', 'Beneficio (€)', 'Rentabilidad (%)', 'Notas'],
        rows: d.positions.map((p) => {
          const x = POSITION_TYPES[p.type] && isInvestment(p) ? positionPerf(p, d.snapshots, d.wealth_moves ?? []) : null
          const interest = x || !POSITION_TYPES[p.type] ? 0 : safeYields(p, d.wealth_moves ?? [])
          return [ent.get(p.entity_id), p.label, POSITION_TYPES[p.type]?.label ?? p.type, Number(p.balance), p.updated_at?.slice(0, 10), x ? x.contributed : '', x ? x.gain : interest || '', x?.pct != null ? Math.round(x.pct * 1000) / 10 : '', p.notes]
        }),
      },
      {
        name: 'Traspasos y rendimientos',
        columns: ['Fecha', 'Tipo', 'Sale de / lo genera', 'Llega a', 'Importe (€)', 'Nota', 'También en Movimientos'],
        rows: byDate(d.wealth_moves ?? []).map((m) => {
          const where = (id: string | null, none: string) => {
            const p = id ? pos.get(id) : undefined
            return p ? [ent.get(p.entity_id), p.label || POSITION_TYPES[p.type]?.label].filter(Boolean).join(' · ') : none
          }
          const kind = m.kind === 'transfer' ? 'Traspaso' : m.kind === 'yield' ? 'Rendimiento' : 'Lo que tenías al empezar'
          return [m.date, kind, m.kind === 'opening' ? '' : where(m.from_position_id, 'Fuera'), where(m.to_position_id, m.kind === 'yield' ? 'La misma cuenta' : 'Fuera'), Number(m.amount), m.notes, !!m.tx_id]
        }),
      },
      {
        name: 'Historial de saldos',
        columns: ['Fecha', 'Entidad', 'Posición', 'Saldo (€)'],
        rows: byDate(d.snapshots).map((s) => {
          const p = pos.get(s.position_id)
          return [s.date, p ? ent.get(p.entity_id) : '', p?.label, Number(s.balance)]
        }),
      },
      {
        name: 'Lo que me deben',
        columns: ['Persona', 'Pendiente de sus gastos (€)', 'Te ha pagado en total (€)', 'A su favor sin asignar (€)', 'Te debe ahora (€)'],
        rows: accounts(d.transactions).map((a) => [a.person || 'Sin nombre', a.owed, a.paid, a.credit, a.balance]),
      },
      {
        name: 'Listas de cobro',
        columns: ['Fecha', 'Lista', 'Para', 'Concepto', 'Fecha del concepto', 'Importe (€)', 'Enlace', 'Pagada el'],
        rows: byDate(d.bills ?? []).flatMap((b) =>
          (d.bill_items ?? [])
            .filter((i) => i.bill_id === b.id)
            .sort((x, y) => x.sort - y.sort)
            .map((i) => [b.date, b.title, b.person, i.description, i.date ?? '', Number(i.amount), i.link, b.paid_at ?? '']),
        ),
      },
      {
        name: 'Devoluciones',
        columns: ['Fecha de compra', 'Libreta', 'Qué devuelves', 'Tienda', 'Te devuelven (€)', 'Estado', 'Devolver antes del', 'Dónde devolverlo', 'Tramitada el', 'Dinero recibido el', 'Gasto enlazado', 'Nota'],
        rows: byDate(d.returns ?? []).map((r) => {
          const t = r.tx_id ? d.transactions.find((x) => x.id === r.tx_id) : undefined
          return [r.date, eco.get(r.economy_id), r.description, r.store, Number(r.amount), RETURN_STATUS[r.status]?.label ?? r.status, r.deadline ?? '', r.place ?? '', r.sent_at ?? '', r.refunded_at ?? '', t ? `${t.description || 'Gasto'} (${t.date})` : 'Suelta', r.notes]
        }),
      },
      { name: 'Libretas', columns: ['Nombre', 'La paga otra persona', 'Quién'], rows: d.economies.map((e) => [e.name, e.settlement, e.settlement_label]) },
      { name: 'Categorías', columns: ['Nombre', 'Tipo', 'Icono', 'Archivada'], rows: d.categories.map((c) => [c.name, KIND[c.kind], c.icon, c.archived]) },
    ]
  },
}
