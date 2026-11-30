import type { DocData, DocItem, DocKind, EventItem, Payment, Profile } from './types'

/** Justificantes y peticiones de señal: textos, valores por defecto y numeración (sin React, se puede probar) */

export const KIND_LABEL: Record<DocKind, string> = { receipt: 'Justificante de pago', deposit: 'Petición de señal' }
export const KIND_TITLE: Record<DocKind, string> = { receipt: 'JUSTIFICANTE DE PAGO', deposit: 'PETICIÓN DE SEÑAL' }
export const EVENT_TYPES = ['Boda religiosa', 'Boda civil', 'Ceremonia', 'Cóctel', 'Comunión', 'Bautizo', 'Evento']
export const METHODS = ['Bizum', 'Transferencia', 'Efectivo', 'Otro']

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** 2026-11-24 → «24 de noviembre de 2026» */
export function longDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return iso
  return `${Number(m[3])} de ${MONTHS[Number(m[2]) - 1]} de ${m[1]}`
}

/** 2026-11-24 → 24/11/2026 (si no es una fecha, se deja tal cual) */
export function shortDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}

/** Importe en euros al estilo de los justificantes: 1.250 € o 99,50 € (sin espacios raros que el PDF no sabe pintar) */
export function euros(n: number): string {
  const v = Math.round((Number(n) || 0) * 100) / 100
  const [int, dec] = Math.abs(v).toFixed(2).split('.')
  const withDots = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${v < 0 ? '-' : ''}${withDots}${dec === '00' ? '' : `,${dec}`} €`
}

/** Siguiente número del año: 2026-001, 2026-002… (cuenta los dos tipos juntos) */
export function nextNumber(docs: Pick<DocItem, 'number'>[], year: string): string {
  let max = 0
  for (const d of docs) {
    const [y, n] = d.number.split('-')
    if (y === year && /^\d+$/.test(n ?? '')) max = Math.max(max, Number(n))
  }
  return `${year}-${String(max + 1).padStart(3, '0')}`
}

/** last = el documento más reciente: se reutiliza su forma de pago (la última que usaste) */
export function emptyData(kind: DocKind, today: string, profile: Profile | null, last?: DocData): DocData {
  return {
    client: '',
    clientId: '',
    treatment: 'D./D.ª',
    eventType: 'Boda religiosa',
    eventDate: '',
    time: '',
    duration: '',
    place: '',
    pack: '',
    extra: '',
    total: 0,
    amount: 0,
    pending: 0,
    method: last?.method || 'Bizum',
    payDate: kind === 'receipt' ? today : addDays(today, 7),
    concept: kind === 'receipt' ? 'Pago de anticipo para la reserva del servicio musical' : 'Señal para la reserva del servicio musical',
    payInfo: last?.payInfo ?? profile?.pay_info ?? '',
    city: profile?.city ?? '',
    issuedOn: today,
  }
}

function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const round = (n: number) => Math.round(n * 100) / 100

/**
 * Documento relleno con lo que ya sabemos del evento.
 * Justificante: el último cobro recibido (o todo lo cobrado). Petición: lo que falta, o un 30 % si aún no ha pagado nada.
 */
export function dataFromEvent(kind: DocKind, e: EventItem, payments: Payment[], profile: Profile | null, today: string, last?: DocData): DocData {
  const base = emptyData(kind, today, profile, last)
  const received = payments.filter((p) => p.event_id === e.id && p.received).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
  const paid = round(received.reduce((s, p) => s + p.amount, 0))
  const total = Number(e.total) || 0
  const lastPay = received[received.length - 1]
  const guessType = EVENT_TYPES.find((t) => e.name.toLowerCase().includes(t.toLowerCase().split(' ')[0])) ?? base.eventType
  const common = {
    ...base,
    client: e.name.replace(/^(boda|comunión|bautizo|cóctel|evento)\s+(de\s+)?/i, '').trim() || e.name,
    eventType: guessType,
    eventDate: e.event_date ? shortDate(e.event_date) : '',
    place: e.place,
    extra: e.requirements,
    total,
  }
  if (kind === 'receipt') {
    const amount = lastPay ? round(lastPay.amount) : 0
    const isFirst = received.length <= 1
    return {
      ...common,
      amount,
      pending: round(Math.max(0, total - paid)),
      payDate: lastPay?.date ?? today,
      concept: isFirst ? base.concept : 'Pago del servicio musical',
    }
  }
  const amount = paid > 0 ? round(Math.max(0, total - paid)) : round(total * 0.3)
  return { ...common, amount, pending: round(Math.max(0, total - paid - amount)) }
}

/** Título que se ve en la lista de documentos */
export function docTitle(kind: DocKind, d: DocData): string {
  return `${kind === 'receipt' ? 'Justificante' : 'Señal'} · ${d.client || 'sin nombre'}`.slice(0, 120)
}

/** Párrafo de arriba (lo que se declara) */
export function introText(kind: DocKind, d: DocData, p: Profile | null): string {
  const who = `${p?.issuer_name || '________________'}${p?.issuer_id ? `, con DNI/NIE ${p.issuer_id},` : ''}`
  const payer = `${d.treatment ? `${d.treatment} ` : ''}${d.client || '________________'}, con DNI/NIE ${d.clientId || '______________'}`
  if (kind === 'receipt') return `${who} declara haber recibido de ${payer}, la cantidad de ${euros(d.amount)} en concepto de ${d.concept || 'pago del servicio musical'}.`
  return `${who} solicita a ${payer}, el pago de una señal de ${euros(d.amount)} en concepto de ${d.concept || 'reserva del servicio musical'}. La fecha quedará reservada en cuanto se reciba la señal.`
}

/** Párrafo de cierre */
export function closingText(kind: DocKind, p: Profile | null): string {
  const who = p?.issuer_name || 'La prestadora del servicio'
  if (kind === 'receipt') return `Mediante la firma del presente documento, ${who} deja constancia de la recepción del importe indicado, correspondiente al servicio musical del evento descrito.`
  return `La señal se descontará del precio total. El resto se abonará antes del evento o el mismo día, según lo acordado. Si tienes cualquier duda, escríbenos sin problema.`
}

/** Filas de «Datos del evento» (solo las que tienen algo) */
export function eventRows(d: DocData): [string, string][] {
  const rows: [string, string][] = [
    ['Tipo de evento', d.eventType],
    ['Cliente', d.client],
    ['Fecha', d.eventDate],
    ['Hora', d.time],
    ['Duración', d.duration],
    ['Lugar', d.place],
    ['Pack contratado', d.pack],
  ]
  return rows.filter(([, v]) => v.trim())
}

/** Filas del recuadro de pago */
export function payRows(kind: DocKind, d: DocData): [string, string][] {
  if (kind === 'receipt')
    return [
      ['Precio total', euros(d.total)],
      ['Importe recibido', euros(d.amount)],
      ['Pendiente', euros(d.pending)],
      ['Forma de pago', [d.method, d.payInfo].filter(Boolean).join(' · ')],
      ['Fecha del pago', shortDate(d.payDate)],
    ].filter(([, v]) => v.trim()) as [string, string][]
  return [
    ['Precio total', euros(d.total)],
    ['Señal a pagar', euros(d.amount)],
    ['Resto', euros(d.pending)],
    ['Pagar antes del', shortDate(d.payDate)],
    ['Cómo pagar', [d.method, d.payInfo].filter(Boolean).join(' · ')],
  ].filter(([, v]) => v.trim()) as [string, string][]
}

/** Nombre del archivo PDF, sin caracteres raros */
export function fileName(kind: DocKind, d: DocData, number: string): string {
  const base = `${kind === 'receipt' ? 'Justificante pago' : 'Peticion senal'} ${d.client || ''} ${number}`
  return `${base
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()}.pdf`
}
