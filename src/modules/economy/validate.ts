import type { Backup } from './importExport'

/**
 * Valida un archivo de importación antes de tocar la base de datos.
 * Los límites son los mismos que impone la base de datos (supabase/economy.sql), así un archivo
 * malformado o manipulado se rechaza entero con un mensaje claro en vez de a medias.
 */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024
const MAX_ROWS = 50_000

const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
const COLOR = /^#[0-9a-fA-F]{6}$/

class Invalid extends Error {}
const fail = (msg: string): never => {
  throw new Invalid(msg)
}

function str(v: unknown, field: string, max: number, min = 0): string {
  if (v == null) v = ''
  if (typeof v !== 'string') fail(`${field}: debe ser texto`)
  const s = (v as string).trim()
  if (s.length < min) fail(`${field}: no puede estar vacío`)
  if (s.length > max) fail(`${field}: máximo ${max} caracteres`)
  return s
}
function num(v: unknown, field: string, min: number, max: number): number {
  const n = typeof v === 'string' ? Number(v) : v
  if (typeof n !== 'number' || !Number.isFinite(n)) fail(`${field}: debe ser un número`)
  if ((n as number) < min || (n as number) > max) fail(`${field}: fuera de rango`)
  return Math.round((n as number) * 100) / 100
}
function oneOf<T extends string>(v: unknown, field: string, options: readonly T[]): T {
  if (!options.includes(v as T)) fail(`${field}: valor no válido`)
  return v as T
}
function id(v: unknown, field: string): string {
  if (typeof v !== 'string' && typeof v !== 'number') fail(`${field}: falta el identificador`)
  const s = String(v)
  if (!s || s.length > 64) fail(`${field}: identificador no válido`)
  return s
}
function optId(v: unknown, field: string): string | null {
  return v == null || v === '' ? null : id(v, field)
}
function list(v: unknown, field: string): unknown[] {
  if (v == null) return []
  if (!Array.isArray(v)) fail(`${field}: debe ser una lista`)
  if ((v as unknown[]).length > MAX_ROWS) fail(`${field}: demasiadas filas`)
  return v as unknown[]
}
function obj(v: unknown, field: string): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail(`${field}: formato no válido`)
  return v as Record<string, unknown>
}
const color = (v: unknown, def: string) => (typeof v === 'string' && COLOR.test(v) ? v : def)
const kind = (v: unknown, f: string) => oneOf(v, f, ['expense', 'income'] as const)
function date(v: unknown, f: string) {
  if (typeof v !== 'string' || !DATE.test(v) || v < '2000-01-01' || v > '2100-12-31') fail(`${f}: fecha no válida (AAAA-MM-DD)`)
  return v as string
}
function month(v: unknown, f: string, optional = false) {
  if (optional && (v == null || v === '')) return null
  if (typeof v !== 'string' || !MONTH.test(v)) fail(`${f}: mes no válido (AAAA-MM)`)
  return v as string
}

export function parseBackup(raw: unknown): Backup {
  try {
    const b = obj(raw, 'archivo')
    if (b.module != null && b.module !== 'economy') fail('este archivo no es del módulo Economía')
    const out: Backup = {
      economies: list(b.economies, 'economías').map((x, i) => {
        const e = obj(x, `economía ${i + 1}`)
        return {
          id: id(e.id, `economía ${i + 1}`),
          name: str(e.name, `economía ${i + 1}: nombre`, 60, 1),
          color: color(e.color, '#6366f1'),
          settlement: e.settlement === true,
          settlement_label: str(e.settlement_label, `economía ${i + 1}: quién la paga`, 60),
          sort: Math.trunc(Number(e.sort) || 0),
        }
      }),
      categories: list(b.categories, 'categorías').map((x, i) => {
        const c = obj(x, `categoría ${i + 1}`)
        return {
          id: id(c.id, `categoría ${i + 1}`),
          name: str(c.name, `categoría ${i + 1}: nombre`, 60, 1),
          kind: kind(c.kind, `categoría ${i + 1}: tipo`),
          color: color(c.color, '#64748b'),
          icon: str(c.icon || '🏷️', `categoría ${i + 1}: icono`, 8, 1),
          sort: Math.trunc(Number(c.sort) || 0),
          archived: c.archived === true,
        }
      }),
      recurring: list(b.recurring, 'fijos').map((x, i) => {
        const r = obj(x, `fijo ${i + 1}`)
        return {
          id: id(r.id, `fijo ${i + 1}`),
          economy_id: id(r.economy_id, `fijo ${i + 1}: economía`),
          kind: kind(r.kind, `fijo ${i + 1}: tipo`),
          description: str(r.description, `fijo ${i + 1}: concepto`, 200),
          category_id: optId(r.category_id, `fijo ${i + 1}: categoría`),
          amount: num(r.amount, `fijo ${i + 1}: cantidad`, 0, 1e9),
          day: Math.trunc(num(r.day ?? 1, `fijo ${i + 1}: día`, 1, 28)),
          start_month: month(r.start_month, `fijo ${i + 1}: mes de inicio`)!,
          end_month: month(r.end_month, `fijo ${i + 1}: mes final`, true),
          last_month: month(r.last_month, `fijo ${i + 1}: último mes`, true),
          active: r.active !== false,
        }
      }),
      transactions: list(b.transactions, 'movimientos').map((x, i) => {
        const t = obj(x, `movimiento ${i + 1}`)
        return {
          id: id(t.id, `movimiento ${i + 1}`),
          economy_id: id(t.economy_id, `movimiento ${i + 1}: economía`),
          kind: kind(t.kind, `movimiento ${i + 1}: tipo`),
          date: date(t.date, `movimiento ${i + 1}: fecha`),
          description: str(t.description, `movimiento ${i + 1}: concepto`, 200),
          category_id: optId(t.category_id, `movimiento ${i + 1}: categoría`),
          amount: num(t.amount, `movimiento ${i + 1}: cantidad`, 0, 1e9),
          is_fixed: t.is_fixed === true,
          recurring_id: optId(t.recurring_id, `movimiento ${i + 1}: fijo`),
          // solo se envía si es true: así se puede importar aunque la columna aún no exista
          ...(t.is_debt_payment === true && t.kind === 'income' ? { is_debt_payment: true } : {}),
        }
      }),
      entities: list(b.entities, 'entidades').map((x, i) => {
        const e = obj(x, `entidad ${i + 1}`)
        return {
          id: id(e.id, `entidad ${i + 1}`),
          name: str(e.name, `entidad ${i + 1}: nombre`, 60, 1),
          notes: str(e.notes, `entidad ${i + 1}: notas`, 300),
          sort: Math.trunc(Number(e.sort) || 0),
        }
      }),
      positions: list(b.positions, 'saldos').map((x, i) => {
        const p = obj(x, `saldo ${i + 1}`)
        return {
          id: id(p.id, `saldo ${i + 1}`),
          entity_id: id(p.entity_id, `saldo ${i + 1}: entidad`),
          type: oneOf(p.type, `saldo ${i + 1}: tipo`, ['cash', 'current', 'savings', 'investment'] as const),
          label: str(p.label, `saldo ${i + 1}: nombre`, 60),
          balance: num(p.balance, `saldo ${i + 1}: importe`, -1e12, 1e12),
          notes: str(p.notes, `saldo ${i + 1}: notas`, 300),
          updated_at: date(p.updated_at, `saldo ${i + 1}: fecha`),
        }
      }),
      snapshots: list(b.snapshots, 'historial').map((x, i) => {
        const s = obj(x, `historial ${i + 1}`)
        return {
          id: id(s.id, `historial ${i + 1}`),
          position_id: id(s.position_id, `historial ${i + 1}: saldo`),
          date: date(s.date, `historial ${i + 1}: fecha`),
          balance: num(s.balance, `historial ${i + 1}: importe`, -1e12, 1e12),
        }
      }),
    }
    if (b.settings != null) {
      const s = obj(b.settings, 'ajustes')
      const mode = (v: unknown, f: string) => oneOf(v ?? 'fixed', f, ['fixed', 'percent'] as const)
      const sm = mode(s.savings_mode, 'ajustes: modo de ahorro')
      const im = mode(s.invest_mode, 'ajustes: modo de inversión')
      out.settings = {
        savings_mode: sm,
        savings_value: num(s.savings_value ?? 0, 'ajustes: ahorro', 0, sm === 'percent' ? 100 : 1e9),
        invest_mode: im,
        invest_value: num(s.invest_value ?? 0, 'ajustes: inversión', 0, im === 'percent' ? 100 : 1e9),
        currency: 'EUR',
      }
    }
    return out
  } catch (e) {
    if (e instanceof Invalid) throw new Error(`Archivo no válido. ${e.message}`)
    throw e
  }
}
