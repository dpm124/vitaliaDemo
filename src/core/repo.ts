import { backend, type Repo } from './backend'

export type { Repo }

/**
 * Acceso a datos de un módulo. Cada módulo usa un prefijo de tabla propio (p. ej. "econ_").
 * Quién guarda los datos (Supabase, el navegador u otro proveedor) lo decide backend/index.ts.
 */
export function createRepo<M extends Record<string, { id: string }>>(prefix: string): Repo<M> {
  return backend.repo<M>(prefix)
}

/** Utilidades para emular los borrados en cascada cuando el proveedor no los hace (modo local) */
export const localCascade = {
  async removeWhere<M extends Record<string, { id: string }>>(repo: Repo<M>, t: keyof M & string, pred: (r: any) => boolean) {
    for (const r of await repo.list(t)) if (pred(r)) await repo.remove(t, r.id)
  },
}
