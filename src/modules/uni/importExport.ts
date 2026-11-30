import { db } from './db'
import { header } from '../../core/download'
import { hhmm } from './calc'
import type { Data } from './store'
import type { UniBackup } from './validate'

/**
 * Copia de seguridad / importación del módulo Uni (JSON).
 * Importar dos veces el mismo archivo no duplica nada:
 *  - las asignaturas se reutilizan si ya hay una con el mismo nombre
 *  - una clase no se añade si ya hay una de esa asignatura el mismo día a la misma hora
 *  - una entrega, una parte de la nota o un apunte del plan no se añaden si ya hay uno igual (asignatura + fecha + título)
 */
export function exportUni(d: Data) {
  const { settings, subjects, classes, tasks, grade_parts, plan } = d
  return { ...header('uni'), settings, subjects, classes, tasks, grade_parts, plan }
}

const low = (s: string) => s.trim().toLowerCase()

export async function importUni(b: UniBackup, current: Data) {
  const subj = new Map<string, string>()
  let subjects = 0
  for (const s of b.subjects) {
    const found = current.subjects.find((x) => low(x.name) === low(s.name))
    if (found) subj.set(s.id, found.id)
    else {
      const { id, ...rest } = s
      subj.set(id, (await db.insert('subjects', [rest]))[0].id)
      subjects++
    }
  }
  const sid = (v: string | null) => (v == null ? null : (subj.get(v) ?? null))

  const ck = (c: { subject_id: string | null; weekday: number; start_time: string }) => `${c.subject_id}|${c.weekday}|${hhmm(c.start_time)}`
  const classes = dedupe(
    b.classes.map(({ id: _id, ...c }) => ({ ...c, subject_id: sid(c.subject_id) as string })),
    current.classes.map(ck),
    ck,
  )
  const tk = (t: { subject_id: string | null; due_date: string; title: string }) => `${t.subject_id}|${t.due_date}|${low(t.title)}`
  const tasks = dedupe(b.tasks.map(({ id: _id, ...t }) => ({ ...t, subject_id: sid(t.subject_id) })), current.tasks.map(tk), tk)
  const gk = (g: { subject_id: string | null; name: string }) => `${g.subject_id}|${low(g.name)}`
  const parts = dedupe(b.grade_parts.map(({ id: _id, ...g }) => ({ ...g, subject_id: sid(g.subject_id) as string })), current.grade_parts.map(gk), gk)
  const pk = (p: { subject_id: string | null; date: string; text: string }) => `${p.subject_id}|${p.date}|${low(p.text)}`
  const plan = dedupe(b.plan.map(({ id: _id, ...p }) => ({ ...p, subject_id: sid(p.subject_id) })), current.plan.map(pk), pk)

  for (const [t, rows] of [['classes', classes], ['tasks', tasks], ['grade_parts', parts], ['plan', plan]] as const)
    for (let i = 0; i < rows.length; i += 500) await db.insert(t, rows.slice(i, i + 500) as never)
  if (b.settings) await db.saveSettings(b.settings)

  return { subjects, classes: classes.length, tasks: tasks.length, grade_parts: parts.length, plan: plan.length }
}

function dedupe<T>(rows: T[], existing: string[], key: (r: T) => string): T[] {
  const taken = new Set(existing)
  return rows.filter((r) => {
    const k = key(r)
    if (taken.has(k)) return false
    taken.add(k)
    return true
  })
}
