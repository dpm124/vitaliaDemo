import { useRef, useState, type ReactNode } from 'react'
import { ModuleDownload } from '../../../core/DataDownload'
import { pickModule } from '../../../core/download'
import { uniBackup } from '../backup'
import { Archive, ArchiveRestore, Plus, Upload } from 'lucide-react'
import { parseAmount } from '../../../core/format'
import { DeleteButton, PageHeader, Sheet } from '../../../core/ui'
import { fmtGrade, nextColor, PALETTE } from '../calc'
import { db } from '../db'
import { importUni } from '../importExport'
import { useStore } from '../store'
import type { Subject } from '../types'
import { MAX_IMPORT_BYTES, parseUniBackup } from '../validate'
import { ErrorBanner } from '../components/bits'

export function SettingsPage() {
  const { error, clearError } = useStore()
  return (
    <div className="space-y-4">
      <PageHeader title="Ajustes" />
      <ErrorBanner error={error} onClose={clearError} />
      <SubjectsSection />
      <PassMarkSection />
      <DataSection />
    </div>
  )
}

function Section({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <section className="card space-y-3">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {desc && <p className="text-sm muted">{desc}</p>}
      </div>
      {children}
    </section>
  )
}

function SubjectsSection() {
  const { data } = useStore()
  const [editing, setEditing] = useState<Subject | 'new' | null>(null)
  const list = [...data.subjects].sort((a, b) => Number(a.archived) - Number(b.archived))
  return (
    <Section title="Asignaturas" desc="Cada una tiene su color en el horario, el calendario y las notas. Archiva las de cursos pasados.">
      <div className="space-y-1">
        {list.map((s) => (
          <button key={s.id} className={`flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 ${s.archived ? 'opacity-50' : ''}`} onClick={() => setEditing(s)}>
            <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="flex-1 truncate font-medium">{s.name}</span>
            {s.archived && <span className="text-xs muted">Archivada</span>}
          </button>
        ))}
      </div>
      <button className="btn-ghost w-full" onClick={() => setEditing('new')}>
        <Plus size={18} /> Asignatura
      </button>
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Nueva asignatura' : 'Asignatura'}>
        {editing !== null && <SubjectForm key={editing === 'new' ? 'new' : editing.id} subject={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </Section>
  )
}

function SubjectForm({ subject, onDone }: { subject?: Subject; onDone: () => void }) {
  const { data, run } = useStore()
  const [name, setName] = useState(subject?.name ?? '')
  const [color, setColor] = useState(subject?.color ?? nextColor(data.subjects))
  const [err, setErr] = useState('')
  const count = subject ? data.tasks.filter((t) => t.subject_id === subject.id).length + data.classes.filter((c) => c.subject_id === subject.id).length : 0

  async function save() {
    const n = name.trim()
    if (!n) return setErr('Ponle un nombre.')
    if (data.subjects.some((s) => s.id !== subject?.id && s.name.toLowerCase() === n.toLowerCase())) return setErr('Ya tienes una asignatura con ese nombre.')
    const ok = await run(() => (subject ? db.update('subjects', subject.id, { name: n, color }) : db.insert('subjects', [{ name: n.slice(0, 60), color, archived: false }])))
    if (ok) onDone()
  }

  return (
    <div className="space-y-4">
      <label className="block">
        <span className="label">Nombre</span>
        <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoFocus={!subject} placeholder="Sistemas Inteligentes" />
      </label>
      <div>
        <span className="label">Color</span>
        <div className="flex flex-wrap gap-2">
          {PALETTE.map((c) => (
            <button key={c} className={`h-9 w-9 rounded-full ${color === c ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Color ${c}`} aria-pressed={color === c} />
          ))}
        </div>
      </div>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <button className="btn-primary w-full" onClick={save}>
        Guardar
      </button>
      {subject && (
        <div className="flex items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button className="btn-ghost flex-1" onClick={() => run(() => db.update('subjects', subject.id, { archived: !subject.archived })).then((ok) => ok && onDone())}>
            {subject.archived ? <ArchiveRestore size={18} /> : <Archive size={18} />} {subject.archived ? 'Recuperar' : 'Archivar'}
          </button>
          <DeleteButton onConfirm={() => run(() => db.remove('subjects', subject.id)).then((ok) => ok && onDone())} />
        </div>
      )}
      {subject && count > 0 && <p className="text-xs muted">Borrarla quita también sus {count} clases y entregas. Si solo ha terminado, mejor archívala.</p>}
    </div>
  )
}

function PassMarkSection() {
  const { data, run } = useStore()
  const [v, setV] = useState(fmtGrade(data.settings.pass_mark))
  const [bad, setBad] = useState(false)
  return (
    <Section title="Nota para aprobar" desc="Se usa en Notas para decirte qué te falta.">
      <input
        className={`input w-24 text-center tabular-nums ${bad ? 'ring-2 ring-rose-500' : ''}`}
        inputMode="decimal"
        value={v}
        aria-label="Nota para aprobar"
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          const n = parseAmount(v)
          if (!(n >= 0 && n <= 10)) return setBad(true)
          setBad(false)
          if (n !== data.settings.pass_mark) run(() => db.saveSettings({ pass_mark: Math.round(n * 100) / 100 }))
        }}
      />
    </Section>
  )
}

function DataSection() {
  const { data, run } = useStore()
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  async function onFile(f: File) {
    if (f.size > MAX_IMPORT_BYTES) return setMsg('El archivo es demasiado grande (máximo 5 MB).')
    setMsg('Importando…')
    try {
      let raw: unknown
      try {
        raw = JSON.parse(await f.text())
      } catch {
        return setMsg('El archivo no es un JSON válido.')
      }
      const b = parseUniBackup(pickModule(raw, 'uni'))
      let res: Awaited<ReturnType<typeof importUni>> | undefined
      await run(async () => {
        res = await importUni(b, data)
      })
      setMsg(
        res
          ? `Importadas ${res.subjects} asignaturas, ${res.classes} clases, ${res.tasks} entregas y exámenes, ${res.grade_parts} partes de nota y ${res.plan} apuntes del plan. Lo que ya tenías no se ha duplicado.`
          : 'No se pudo importar.',
      )
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      if (file.current) file.current.value = ''
    }
  }
  return (
    <Section title="Tus datos" desc="Descarga una copia de seguridad (también desde tu perfil, arriba a la derecha) o importa datos (por ejemplo, desde tu Google Sheet). Importar dos veces no duplica nada.">
      <ModuleDownload backup={uniBackup} />
      <button className="btn-ghost w-full" onClick={() => file.current?.click()}><Upload size={18} /> Importar</button>
      <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      {msg && <p className="text-sm muted">{msg}</p>}
    </Section>
  )
}
