import type { AppModule } from './modules'

/**
 * Descargar los datos del usuario: copia completa (JSON, se puede volver a importar) y
 * hoja de cálculo (.xlsx, se abre en Excel, Numbers, Google Sheets o la vista previa del iPhone).
 * Todo se genera en el navegador: no se sube nada a ningún servicio. Formato: docs/descargar-datos.md
 */

/** Versión del formato de las copias (sube si cambia de forma incompatible) */
export const BACKUP_VERSION = 1

/** Una celda: texto, número, sí/no o vacía */
export type Cell = string | number | boolean | null | undefined

/** Una hoja de la hoja de cálculo: nombre, cabecera y filas */
export interface SheetTable {
  name: string
  columns: string[]
  rows: Cell[][]
}

/** Lo que cada módulo sabe hacer para que el usuario descargue sus datos */
export interface ModuleBackup {
  /** Nombre corto para el archivo, p. ej. "economia" → vitalia-economia-2026-11-26.json */
  file: string
  /** Carga todos los datos del usuario del módulo, en el formato de su copia de seguridad */
  load(): Promise<Record<string, unknown>>
  /** Hojas legibles (nombres en vez de ids) a partir de lo que devuelve load() */
  sheets(data: Record<string, unknown>): SheetTable[]
}

/** Fecha de hoy (YYYY-MM-DD) para el nombre del archivo */
export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Cabecera común de una copia: qué app, qué módulo, versión y cuándo se hizo */
export const header = (module: string) => ({ app: 'econom', module, version: BACKUP_VERSION, exported_at: new Date().toISOString() })

/**
 * Si el archivo es una copia de "Descargar todo", devuelve la parte de ese módulo; si no, el archivo tal cual.
 * Así cada módulo puede importar tanto su copia como la copia completa.
 */
export function pickModule(raw: unknown, id: string): unknown {
  if (raw && typeof raw === 'object' && (raw as { module?: unknown }).module === 'all') {
    const part = (raw as { modules?: Record<string, unknown> }).modules?.[id]
    if (!part) throw new Error('Esta copia completa no tiene datos de este módulo.')
    return part
  }
  return raw
}

/** Junta los datos de todos los módulos en una sola copia y una sola hoja de cálculo */
export async function loadEverything(mods: Pick<AppModule, 'id' | 'name' | 'backup'>[]) {
  const modules: Record<string, Record<string, unknown>> = {}
  const failed: string[] = []
  const sheets: SheetTable[] = []
  for (const m of mods) {
    if (!m.backup) continue
    try {
      const data = await m.backup.load()
      modules[m.id] = data
      for (const t of m.backup.sheets(data)) sheets.push({ ...t, name: `${m.name} · ${t.name}` })
    } catch {
      failed.push(m.name)
    }
  }
  return { all: { ...header('all'), modules }, sheets, failed }
}

/* ---------- JSON ---------- */

export function jsonFile(data: unknown, name: string): File {
  return new File([JSON.stringify(data, null, 1)], name, { type: 'application/json' })
}

/* ---------- Hoja de cálculo (.xlsx) ---------- */

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const esc = (s: string) =>
  s
    // caracteres de control que no admite XML
    // oxlint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** Nombre de columna de Excel: 0 → A, 26 → AA */
function col(i: number) {
  let s = ''
  for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s
  return s
}

function cellXml(v: Cell, ref: string, bold = false) {
  const s = bold ? ' s="1"' : ''
  if (v == null || v === '') return ''
  if (typeof v === 'number') return Number.isFinite(v) ? `<c r="${ref}"${s}><v>${v}</v></c>` : ''
  const text = typeof v === 'boolean' ? (v ? 'Sí' : 'No') : v
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(text)}</t></is></c>`
}

function sheetXml(t: SheetTable) {
  const rows = [t.columns as Cell[], ...t.rows]
    .map((r, i) => `<row r="${i + 1}">${r.map((v, j) => cellXml(v, `${col(j)}${i + 1}`, i === 0)).join('')}</row>`)
    .join('')
  const widths = t.columns.map((c, j) => {
    const longest = Math.max(c.length, ...t.rows.slice(0, 200).map((r) => String(r[j] ?? '').length))
    return `<col min="${j + 1}" max="${j + 1}" width="${Math.min(60, Math.max(8, longest + 2))}" customWidth="1"/>`
  })
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    // la cabecera se queda fija al bajar
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    (widths.length ? `<cols>${widths.join('')}</cols>` : '') +
    `<sheetData>${rows}</sheetData></worksheet>`
  )
}

/** Excel exige nombres de hoja únicos, de 31 caracteres como mucho y sin : \ / ? * [ ] */
function sheetNames(tables: SheetTable[]) {
  const used = new Set<string>()
  return tables.map((t) => {
    const base = (t.name.replace(/[:\\/?*[\]]/g, ' ').trim() || 'Hoja').slice(0, 31)
    let name = base
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 28)} ${n}`
    used.add(name.toLowerCase())
    return name
  })
}

export function xlsxBytes(tables: SheetTable[]): Uint8Array {
  const list = tables.length ? tables : [{ name: 'Datos', columns: ['Sin datos'], rows: [] }]
  const names = sheetNames(list)
  const files: Record<string, string> = {
    '[Content_Types].xml':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      list.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
      '</Types>',
    '_rels/.rels':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
      '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      list.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
      `<Relationship Id="rId${list.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    // estilo 1 = negrita (cabeceras)
    'xl/styles.xml':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>',
  }
  list.forEach((t, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(t)))
  return zip(files)
}

export function xlsxFile(tables: SheetTable[], name: string): File {
  return new File([xlsxBytes(tables) as BlobPart], name, { type: XLSX_TYPE })
}

/* ---------- ZIP (sin comprimir; basta para el .xlsx) ---------- */

const CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(b: Uint8Array) {
  let c = 0xffffffff
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export function zip(files: Record<string, string | Uint8Array>): Uint8Array {
  const enc = new TextEncoder()
  const parts: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  for (const [path, content] of Object.entries(files)) {
    const name = enc.encode(path)
    const data = typeof content === 'string' ? enc.encode(content) : content
    const crc = crc32(data)
    const local = new Uint8Array(30 + name.length)
    const v = new DataView(local.buffer)
    v.setUint32(0, 0x04034b50, true)
    v.setUint16(4, 20, true)
    v.setUint16(6, 0x0800, true) // nombres en UTF-8
    v.setUint16(8, 0, true) // sin comprimir
    v.setUint16(12, 0x21, true) // fecha 1980-01-01
    v.setUint32(14, crc, true)
    v.setUint32(18, data.length, true)
    v.setUint32(22, data.length, true)
    v.setUint16(26, name.length, true)
    local.set(name, 30)
    const dir = new Uint8Array(46 + name.length)
    const w = new DataView(dir.buffer)
    w.setUint32(0, 0x02014b50, true)
    w.setUint16(4, 20, true)
    w.setUint16(6, 20, true)
    w.setUint16(8, 0x0800, true)
    w.setUint16(14, 0x21, true)
    w.setUint32(16, crc, true)
    w.setUint32(20, data.length, true)
    w.setUint32(24, data.length, true)
    w.setUint16(28, name.length, true)
    w.setUint32(42, offset, true)
    dir.set(name, 46)
    parts.push(local, data)
    central.push(dir)
    offset += local.length + data.length
  }
  const size = central.reduce((n, c) => n + c.length, 0)
  const end = new Uint8Array(22)
  const e = new DataView(end.buffer)
  e.setUint32(0, 0x06054b50, true)
  e.setUint16(8, central.length, true)
  e.setUint16(10, central.length, true)
  e.setUint32(12, size, true)
  e.setUint32(16, offset, true)
  const all = [...parts, ...central, end]
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of all) {
    out.set(p, at)
    at += p.length
  }
  return out
}

/* ---------- Guardar en el dispositivo ---------- */

/**
 * Guarda el archivo. En móvil abre el menú de compartir (en iPhone: "Guardar en Archivos", AirDrop, Drive…),
 * que es lo que funciona también con la app añadida a la pantalla de inicio. En ordenador lo descarga.
 * Devuelve 'tap' si el navegador pide otro toque del usuario para compartir (pasa si preparar el archivo tardó).
 */
export async function saveFile(file: File): Promise<'saved' | 'cancelled' | 'tap'> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  const mobile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  if (mobile && nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: file.name })
      return 'saved'
    } catch (e) {
      const n = (e as Error).name
      if (n === 'AbortError') return 'cancelled'
      if (n === 'NotAllowedError') return 'tap'
      // si compartir falla por otra cosa, se descarga como en el ordenador
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  return 'saved'
}
