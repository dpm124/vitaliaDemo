import { useStore } from '../store'
import type { Task } from '../types'
import { useToast } from './bits'

/** Marcar una entrega como hecha con un toque, con "Deshacer" unos segundos */
export function useTaskToggle() {
  const { patch } = useStore()
  const t = useToast()
  const toggle = (task: Task) => {
    patch('tasks', task.id, { done: !task.done })
    if (!task.done) t.show('Entregada', { label: 'Deshacer', onClick: () => (patch('tasks', task.id, { done: false }), t.hide()) })
  }
  return { toggle, toast: t.toast }
}
