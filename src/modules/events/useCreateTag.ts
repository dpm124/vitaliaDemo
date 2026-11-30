import { db } from './db'
import { useStore } from './store'

/** Crea una etiqueta y devuelve su id (o '' si falló) */
export function useCreateTag() {
  const { run } = useStore()
  return async (name: string, color: string) => {
    let id = ''
    await run(async () => {
      const [t] = await db.insert('tags', [{ name: name.trim().slice(0, 30), color }])
      id = t.id
    })
    return id
  }
}
