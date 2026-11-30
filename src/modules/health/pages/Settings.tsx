import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ModuleDownload } from '../../../core/DataDownload'
import { pickModule } from '../../../core/download'
import { healthBackup } from '../backup'
import { Check, Copy, FileSpreadsheet, KeyRound, Plus, Upload } from 'lucide-react'
import { backend } from '../../../core/backend'
import { PageHeader, Sheet } from '../../../core/ui'
import { liters, num } from '../calc'
import { db } from '../db'
import { importHealth } from '../importExport'
import { useStore } from '../store'
import { appsScript, newToken, sha256Hex } from '../sync'
import type { Exercise, ExportKey } from '../types'
import { MAX_IMPORT_BYTES, parseHealthBackup } from '../validate'
import { ErrorBanner, MuscleTag, Stepper } from '../components/bits'
import { ExerciseForm } from '../components/ExerciseForm'

export function SettingsPage() {
  const { error, clearError } = useStore()
  return (
    <div className="space-y-4">
      <PageHeader title="Ajustes" />
      <ErrorBanner error={error} onClose={clearError} />
      <Exercises />
      <Water />
      {backend.externalCall && <GoogleSheets />}
      <DataSection />
    </div>
  )
}

function Section({ title, desc, action, children }: { title: string; desc?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="card space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {desc && <p className="text-sm muted">{desc}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

const MODE_LABEL = { weight: '', assisted: 'Asistida', reps: 'Solo reps' }

/* ---------- Catálogo de ejercicios ---------- */
function Exercises() {
  const { data } = useStore()
  const [edit, setEdit] = useState<Exercise | 'new' | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const active = data.exercises.filter((e) => !e.archived)
  const archived = data.exercises.filter((e) => e.archived)
  const byGroup = new Map<string, Exercise[]>()
  for (const e of [...(showArchived ? data.exercises : active)].sort((a, b) => a.name.localeCompare(b.name, 'es')))
    byGroup.set(e.muscle || 'Sin grupo', [...(byGroup.get(e.muscle || 'Sin grupo') ?? []), e])
  return (
    <Section
      title="Ejercicios"
      desc="Tu catálogo. Toca uno para cambiar el nombre, el grupo o cuánto suben los botones − / +."
      action={
        <button className="btn-ghost shrink-0 px-3 py-1.5 text-sm" onClick={() => setEdit('new')}>
          <Plus size={16} /> Nuevo
        </button>
      }
    >
      {[...byGroup.entries()]
        .sort(([a], [b]) => a.localeCompare(b, 'es'))
        .map(([g, list]) => (
          <div key={g}>
            <MuscleTag muscle={g} />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {list.map((e) => (
                <button
                  key={e.id}
                  className={`chip bg-slate-100 dark:bg-slate-800 ${e.archived ? 'opacity-50' : ''}`}
                  onClick={() => setEdit(e)}
                >
                  {e.name}
                  {MODE_LABEL[e.mode] && <span className="ml-1 text-xs muted">· {MODE_LABEL[e.mode]}</span>}
                </button>
              ))}
            </div>
          </div>
        ))}
      {!data.exercises.length && <p className="text-sm muted">Aún no hay ejercicios. Crea uno o importa tu historial abajo.</p>}
      {archived.length > 0 && (
        <button className="text-sm font-medium text-indigo-600 dark:text-indigo-400" onClick={() => setShowArchived(!showArchived)}>
          {showArchived ? 'Ocultar archivados' : `Ver archivados (${archived.length})`}
        </button>
      )}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Nuevo ejercicio' : 'Editar ejercicio'}>
        {edit && <ExerciseForm key={edit === 'new' ? 'new' : edit.id} exercise={edit === 'new' ? undefined : edit} onDone={() => setEdit(null)} />}
      </Sheet>
    </Section>
  )
}

/* ---------- Agua ---------- */
function Water() {
  const { data, run } = useStore()
  const [s, setS] = useState(data.settings)
  const [saved, setSaved] = useState(false)
  const [base, setBase] = useState(data.settings)
  if (base !== data.settings) {
    setBase(data.settings)
    setS(data.settings)
  }
  const dirty = s.water_glass_ml !== data.settings.water_glass_ml || s.water_goal !== data.settings.water_goal
  const valid = s.water_glass_ml >= 50 && s.water_glass_ml <= 3000 && s.water_goal >= 1 && s.water_goal <= 30
  return (
    <Section title="Agua" desc={`Objetivo: ${s.water_goal} vasos de ${s.water_glass_ml} ml = ${num(liters(s.water_goal, s.water_glass_ml))} L al día.`}>
      <div className="flex gap-3">
        <Stepper label="Vaso (ml)" step={50} value={s.water_glass_ml} onChange={(v) => setS({ ...s, water_glass_ml: Math.round(v) })} />
        <Stepper label="Vasos al día" step={1} value={s.water_goal} onChange={(v) => setS({ ...s, water_goal: Math.round(v) })} />
      </div>
      {!valid && <p className="text-sm text-rose-600 dark:text-rose-400">El vaso va de 50 a 3000 ml y el objetivo de 1 a 30 vasos.</p>}
      <button
        className="btn-primary w-full"
        disabled={!dirty || !valid}
        onClick={() =>
          run(async () => {
            await db.saveSettings(s)
            setSaved(true)
            setTimeout(() => setSaved(false), 2000)
          })
        }
      >
        {saved ? <><Check size={18} /> Guardado</> : 'Guardar'}
      </button>
    </Section>
  )
}

/* ---------- Copia en Google Sheets ---------- */
function GoogleSheets() {
  const { run } = useStore()
  const [key, setKey] = useState<ExportKey | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [copied, setCopied] = useState<'token' | 'script' | null>(null)
  const [msg, setMsg] = useState('')
  const call = backend.externalCall!

  const load = () => db.getExportKey().then(setKey, (e: Error) => setMsg(e.message))
  useEffect(() => {
    load()
  }, [])

  async function create() {
    const t = newToken()
    const ok = await run(() => sha256Hex(t).then((h) => db.setExportKey(h)))
    if (ok) setToken(t)
    await load()
  }
  async function revoke() {
    await run(() => db.setExportKey(null))
    setToken(null)
    await load()
  }
  async function copy(what: 'token' | 'script', text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(what)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      setMsg('No se ha podido copiar. Selecciona el texto y cópialo a mano.')
    }
  }

  const active = !!key?.token_hash
  return (
    <Section
      title="Google Sheets"
      desc="Copia tus entrenos, peso, creatina y agua en tu Google Sheet cada hora (para verlos allí o en Gemini). Solo lee: desde el Sheet no se puede cambiar nada de la app."
    >
      {key === null ? (
        <p className="text-sm muted">Cargando…</p>
      ) : !active ? (
        <button className="btn-primary w-full" onClick={create}>
          <KeyRound size={18} /> Crear mi clave
        </button>
      ) : (
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm">
            <FileSpreadsheet size={18} className="text-emerald-600" />
            {key.last_used_at ? `Activa. Última copia: ${new Date(key.last_used_at).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}` : 'Activa. Aún no se ha hecho ninguna copia.'}
          </p>
          {token && (
            <div className="space-y-2 rounded-xl bg-amber-50 p-3 dark:bg-amber-950/40">
              <p className="text-sm font-medium text-amber-900 dark:text-amber-200">Tu clave (solo se enseña ahora; guárdala en el Sheet y no la compartas):</p>
              <code className="block break-all rounded-lg bg-white p-2 text-xs dark:bg-slate-900">{token}</code>
              <button className="btn-ghost w-full" onClick={() => copy('token', token)}>
                {copied === 'token' ? <Check size={18} /> : <Copy size={18} />} Copiar clave
              </button>
            </div>
          )}
          <ol className="list-decimal space-y-1 pl-5 text-sm muted">
            <li>En tu Google Sheet: Extensiones → Apps Script.</li>
            <li>Borra lo que haya, pega el script y guarda.</li>
            <li>Recarga el Sheet: aparece el menú <b>Vitalia</b>. Usa «1. Poner mi clave» y luego «2. Copiar cada hora».</li>
          </ol>
          <button className="btn-ghost w-full" onClick={() => copy('script', appsScript(call))}>
            {copied === 'script' ? <Check size={18} /> : <Copy size={18} />} Copiar script
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-ghost text-sm" onClick={create}>Cambiar clave</button>
            <button className="btn-danger text-sm" onClick={revoke}>Desactivar</button>
          </div>
          <p className="text-xs muted">Si pierdes la clave o crees que alguien la tiene, cámbiala: la anterior deja de funcionar al momento.</p>
        </div>
      )}
      {msg && <p className="text-sm muted">{msg}</p>}
    </Section>
  )
}

/* ---------- Copia de seguridad e importación ---------- */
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
      const b = parseHealthBackup(pickModule(raw, 'health'))
      let res: Awaited<ReturnType<typeof importHealth>> | undefined
      await run(async () => {
        res = await importHealth(b, data)
      })
      setMsg(
        res
          ? `Importados ${res.sets} series en ${res.sessions} entrenos nuevos y ${res.exercises} ejercicios nuevos. Lo que ya tenías no se ha duplicado.`
          : 'No se pudo importar.',
      )
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      if (file.current) file.current.value = ''
    }
  }
  return (
    <Section title="Tus datos" desc="Descarga una copia de seguridad (también desde tu perfil, arriba a la derecha) o importa datos (por ejemplo, el historial de tu Google Sheet). Importar dos veces no duplica nada.">
      <ModuleDownload backup={healthBackup} />
      <button className="btn-ghost w-full" onClick={() => file.current?.click()}><Upload size={18} /> Importar</button>
      <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      {msg && <p className="text-sm muted">{msg}</p>}
    </Section>
  )
}
