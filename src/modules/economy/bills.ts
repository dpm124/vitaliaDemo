import { money } from '../../core/format'
import type { Bill, BillItem } from './types'

/** Líneas de una lista, en su orden */
export const billItems = (items: BillItem[], billId: string) =>
  items.filter((i) => i.bill_id === billId).sort((a, b) => a.sort - b.sort || (a.date ?? '').localeCompare(b.date ?? ''))

export const billTotal = (items: BillItem[]) => Math.round(items.reduce((a, i) => a + Number(i.amount), 0) * 100) / 100

const fmtDate = (iso: string, year = false) =>
  new Date(iso + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) })

/** Texto para pegar en WhatsApp (los *asteriscos* salen en negrita) */
export function billText(bill: Bill, items: BillItem[]) {
  const lines = [
    `🧾 *${bill.title}*`,
    [bill.person && `Para: ${bill.person}`, fmtDate(bill.date, true)].filter(Boolean).join(' · '),
    '',
    ...items.map((i) => `• ${i.description}${i.date ? ` (${fmtDate(i.date)})` : ''}: ${money(Number(i.amount))}${i.link ? `\n  ${i.link}` : ''}`),
    '',
    `*Total: ${money(billTotal(items))}*`,
  ]
  if (bill.note) lines.push('', bill.note)
  return lines.join('\n')
}

/** Lo que falta por cobrar de todas las listas pendientes */
export function pendingTotal(bills: Bill[], items: BillItem[]) {
  const open = new Set(bills.filter((b) => !b.paid_at).map((b) => b.id))
  return billTotal(items.filter((i) => open.has(i.bill_id)))
}

