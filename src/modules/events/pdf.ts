import { closingText, eventRows, introText, KIND_TITLE, longDate, payRows, euros, shortDate } from './docs'
import type { DocData, DocKind, Profile } from './types'

/** Colores de la marca (rosa y vino) */
const WINE = '#9f1239'
const PINK = '#fbcfe8'
const BLUSH = '#fdf2f8'
const INK = '#1f2937'
const MUTED = '#6b7280'

const M = 18 // margen
const W = 210 - 2 * M // ancho útil

/** La fuente estándar del PDF solo sabe pintar Latin-1 (+€): cambiamos lo demás por algo parecido */
const safe = (s: string) =>
  s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, '-')
    .replace(/[   ]/g, ' ')
    .replace(/[^\x20-\x7E -ÿ€\n]/g, '')

/**
 * Genera el PDF de un documento (justificante o petición de señal) en el propio navegador, gratis.
 * Texto de verdad (se puede copiar y buscar), A4, una página normalmente.
 */
export async function buildPdf(kind: DocKind, d: DocData, number: string, p: Profile | null): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  doc.setProperties({ title: `${KIND_TITLE[kind]} ${number}`, author: p?.issuer_name ?? '', creator: 'Vitalia' })
  let y = 0

  const text = (s: string, x: number, yy: number, o: { size?: number; bold?: boolean; color?: string; align?: 'left' | 'center' | 'right'; italic?: boolean } = {}) => {
    doc.setFont('helvetica', o.bold ? (o.italic ? 'bolditalic' : 'bold') : o.italic ? 'italic' : 'normal')
    doc.setFontSize(o.size ?? 10)
    doc.setTextColor(o.color ?? INK)
    doc.text(safe(s), x, yy, { align: o.align ?? 'left' })
  }
  const para = (s: string, x: number, width: number, o: { size?: number; color?: string; lh?: number } = {}) => {
    const size = o.size ?? 10.5
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(size)
    doc.setTextColor(o.color ?? INK)
    const lines = doc.splitTextToSize(safe(s), width) as string[]
    const lh = o.lh ?? size * 0.5
    for (const l of lines) {
      if (y > 280) {
        doc.addPage()
        y = 20
      }
      doc.text(l, x, y)
      y += lh
    }
  }
  const image = (src: string, x: number, yy: number, maxW: number, maxH: number, align: 'left' | 'center' = 'left') => {
    try {
      const fmt = src.startsWith('data:image/png') ? 'PNG' : src.startsWith('data:image/webp') ? 'WEBP' : 'JPEG'
      const { width, height } = doc.getImageProperties(src)
      const k = Math.min(maxW / width, maxH / height)
      const w = width * k
      const h = height * k
      doc.addImage(src, fmt, align === 'center' ? x - w / 2 : x, yy + (maxH - h), w, h)
    } catch {
      // una imagen rota no debe impedir descargar el documento
    }
  }

  // Cabecera: franja vino + línea rosa
  doc.setFillColor(WINE)
  doc.rect(0, 0, 210, 5, 'F')
  doc.setFillColor(PINK)
  doc.rect(0, 5, 210, 1.2, 'F')

  if (p?.logo) image(p.logo, M, 11, 30, 30)
  text(KIND_TITLE[kind], 210 - M, 22, { size: 17, bold: true, color: WINE, align: 'right' })
  text('Servicio musical', 210 - M, 28.5, { size: 10.5, color: MUTED, align: 'right' })
  text(`Nº ${number}  ·  ${shortDate(d.issuedOn)}`, 210 - M, 34, { size: 9, color: MUTED, align: 'right' })

  // Párrafo principal
  y = 50
  para(introText(kind, d, p), M, W)

  // Recuadro con el importe destacado
  y += 3
  doc.setFillColor(BLUSH)
  doc.setDrawColor(PINK)
  doc.setLineWidth(0.4)
  doc.roundedRect(M, y, W, 20, 3, 3, 'FD')
  text(kind === 'receipt' ? 'IMPORTE RECIBIDO' : 'SEÑAL PARA RESERVAR LA FECHA', M + 6, y + 7, { size: 8, bold: true, color: WINE })
  text(euros(d.amount), M + 6, y + 15.5, { size: 20, bold: true, color: WINE })
  const side = kind === 'receipt' ? [d.method, d.payDate ? `el ${shortDate(d.payDate)}` : ''].filter(Boolean).join(' · ') : d.payDate ? `Antes del ${shortDate(d.payDate)}` : ''
  if (side) text(side, M + W - 6, y + 11.5, { size: 10, color: INK, align: 'right' })
  if (d.pending > 0) text(`Pendiente: ${euros(d.pending)}`, M + W - 6, y + 16.5, { size: 9, color: MUTED, align: 'right' })
  y += 27

  // Dos tarjetas: datos del evento y detalle del pago
  const colW = (W - 6) / 2
  const card = (title: string, rows: [string, string][], x: number, top: number, measureOnly: boolean) => {
    let yy = top + 8
    if (!measureOnly) text(title, x + 5, top + 6.5, { size: 8.5, bold: true, color: WINE })
    yy += 2
    for (const [k, v] of rows) {
      doc.setFontSize(10)
      const lines = doc.splitTextToSize(safe(v), colW - 10) as string[]
      if (!measureOnly) {
        text(k, x + 5, yy, { size: 8, color: MUTED })
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(10)
        doc.setTextColor(INK)
        lines.forEach((l, i) => doc.text(l, x + 5, yy + 4.5 + i * 4.6))
      }
      yy += 4.5 + lines.length * 4.6 + 1.6
    }
    return yy - top + 2
  }
  const evRows = eventRows(d)
  const pRows = payRows(kind, d)
  const h = Math.max(card('', evRows, M, y, true), card('', pRows, M, y, true), 30)
  doc.setDrawColor(PINK)
  doc.setFillColor('#ffffff')
  doc.roundedRect(M, y, colW, h, 3, 3, 'FD')
  doc.roundedRect(M + colW + 6, y, colW, h, 3, 3, 'FD')
  card('DATOS DEL EVENTO', evRows, M, y, false)
  card(kind === 'receipt' ? 'DETALLE DEL PAGO' : 'DETALLE DE LA SEÑAL', pRows, M + colW + 6, y, false)
  y += h + 7

  // Otras condiciones
  const extra = d.extra
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (extra.length) {
    text('OTRAS CONDICIONES', M, y, { size: 8.5, bold: true, color: WINE })
    y += 5
    for (const l of extra) {
      doc.setFillColor(WINE)
      doc.circle(M + 1.3, y - 1.3, 0.7, 'F')
      para(l, M + 4, W - 4, { size: 10 })
      y += 0.6
    }
    y += 3
  }

  para(closingText(kind, p), M, W, { size: 10, color: '#374151' })
  y += 8

  // Firmas
  if (y > 240) {
    doc.addPage()
    y = 30
  }
  const left = M + W / 4
  const right = M + (3 * W) / 4
  text('Prestadora del servicio', left, y, { size: 9, color: MUTED, align: 'center' })
  text(kind === 'receipt' ? 'Persona que realiza el pago' : 'Conforme, el cliente', right, y, { size: 9, color: MUTED, align: 'center' })
  if (p?.signature) image(p.signature, left, y + 2, 45, 20, 'center')
  doc.setDrawColor('#d1d5db')
  doc.setLineWidth(0.3)
  doc.line(left - 28, y + 24, left + 28, y + 24)
  doc.line(right - 28, y + 24, right + 28, y + 24)
  text(p?.issuer_name || '', left, y + 29, { size: 10, align: 'center' })
  text(d.client, right, y + 29, { size: 10, align: 'center' })
  y += 42

  text(`En ${d.city || '________'}, a ${longDate(d.issuedOn)}`, 105, Math.min(y, 278), { size: 10, align: 'center', color: '#374151' })

  // Pie
  doc.setDrawColor(PINK)
  doc.setLineWidth(0.6)
  doc.line(M, 286, 210 - M, 286)
  text([p?.issuer_name, p?.issuer_id && `DNI/NIE ${p.issuer_id}`, p?.city].filter(Boolean).join('  ·  '), 105, 291, { size: 8, color: MUTED, align: 'center' })

  return doc.output('blob')
}

/** Descarga (o abre en el móvil) el PDF */
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
