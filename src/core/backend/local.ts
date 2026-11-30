import type { Backend, Repo } from './types'
import { loadSeed, localToday } from './demo'

/** Dónde se guardan los datos: en la demo, solo en memoria (se pierden al recargar); si no, en localStorage */
interface Store {
  get(k: string): string | null
  set(k: string, v: string): void
}
let memory: Map<string, string> | null = null
const store: Store = __DEMO__
  ? {
      get: (k) => (memory ??= loadSeed(__DEMO_SEED__, localToday())).get(k) ?? null,
      set: (k, v) => void (memory ??= loadSeed(__DEMO_SEED__, localToday())).set(k, v),
    }
  : {
      get: (k) => localStorage.getItem('econom:' + k),
      set: (k, v) => localStorage.setItem('econom:' + k, v),
    }

/**
 * Adaptador local: sin cuentas, los datos se guardan en el navegador (localStorage).
 * Se usa en el modo local (sin proveedor configurado) y en la demo (ahí solo en memoria, ver demo.ts).
 */
export const localBackend: Backend = {
  name: 'local',
  auth: null,
  cascades: false,
  repo: localRepo,
  externalCall: null, // los datos solo están en este navegador
}

function newId(): string {
  // randomUUID solo existe en contextos seguros (https o localhost)
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

function localRepo<M extends Record<string, { id: string }>>(prefix: string): Repo<M> {
  const read = <T,>(k: string, def: T): T => {
    try {
      const v = store.get(prefix + k)
      return v ? (JSON.parse(v) as T) : def
    } catch {
      return def
    }
  }
  const write = (k: string, v: unknown) => {
    try {
      store.set(prefix + k, JSON.stringify(v))
    } catch {
      throw new Error('No se pueden guardar datos en este navegador (almacenamiento bloqueado o lleno)')
    }
  }
  return {
    async list(t) {
      return read<any[]>(t, [])
    },
    async insert(t, rows, upsertOn) {
      const all = read<any[]>(t, [])
      if (!upsertOn) {
        const created = rows.map((r) => ({ ...r, id: newId() })) as any[]
        write(t, [...all, ...created])
        return created
      }
      // Como ON CONFLICT … DO UPDATE: si ya hay una fila con la misma clave, se actualiza y conserva su id
      const cols = upsertOn.split(',')
      const keyOf = (r: any) => cols.map((c) => r[c]).join('|')
      const out: any[] = []
      for (const r of rows as any[]) {
        const i = all.findIndex((x) => keyOf(x) === keyOf(r))
        const row = i >= 0 ? { ...all[i], ...r, id: all[i].id } : { ...r, id: newId() }
        if (i >= 0) all[i] = row
        else all.push(row)
        out.push(row)
      }
      write(t, all)
      return out
    },
    async update(t, id, patch) {
      write(t, read<any[]>(t, []).map((r) => (r.id === id ? { ...r, ...patch } : r)))
    },
    async remove(t, id) {
      write(t, read<any[]>(t, []).filter((r) => r.id !== id))
    },
    async getDoc(name, def) {
      return { ...def, ...read<object>(name, {}) }
    },
    async setDoc(name, doc) {
      write(name, doc)
    },
  }
}
