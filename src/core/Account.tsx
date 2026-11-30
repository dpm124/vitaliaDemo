import { useEffect, useState } from 'react'
import { KeyRound, LogOut, ShieldCheck, Trash2 } from 'lucide-react'
import { backend, type MfaEnrollment, type MfaFactor } from './backend'
import { useAuth } from './auth'
import { checkPassword, PASSWORD_HINT } from './password'
import { authError } from './errors'

/** Seguridad de la cuenta: contraseña, verificación en dos pasos, borrar cuenta y cerrar sesión */
export function AccountSecurity() {
  const { signOut } = useAuth()
  return (
    <div className="space-y-3">
      <ChangePassword />
      <TwoFactor />
      <DeleteAccount />
      <button className="btn-ghost w-full" onClick={() => signOut()}>
        <LogOut size={18} /> Cerrar sesión en todos los dispositivos
      </button>
    </div>
  )
}

function Box({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
      <div className="flex items-center gap-2 text-sm font-semibold">
        {icon} {title}
      </div>
      {children}
    </div>
  )
}

function ChangePassword() {
  const { user, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  // las cuentas que solo entran con Google no tienen contraseña
  if (!backend.auth || !user?.hasPassword) return null
  async function save(e: React.FormEvent) {
    e.preventDefault()
    const weak = checkPassword(pw, user?.email)
    if (weak) return setMsg(weak)
    try {
      await backend.auth!.updatePassword(pw)
    } catch (e2) {
      return setMsg(authError(e2))
    }
    await signOut('Contraseña cambiada. Entra con la nueva.')
  }
  return (
    <Box icon={<KeyRound size={16} />} title="Contraseña">
      {!open ? (
        <button className="text-sm text-indigo-600 dark:text-indigo-400" onClick={() => setOpen(true)}>Cambiar contraseña</button>
      ) : (
        <form className="space-y-2" onSubmit={save}>
          <input className="input" type="password" autoComplete="new-password" maxLength={72} placeholder="Nueva contraseña" value={pw} onChange={(e) => { setPw(e.target.value); setMsg('') }} aria-label="Nueva contraseña" />
          <p className="text-xs muted">{PASSWORD_HINT} Al guardarla se cierran todas tus sesiones.</p>
          {msg && <p className="text-sm text-rose-600">{msg}</p>}
          <button className="btn-primary w-full">Guardar contraseña</button>
        </form>
      )}
    </Box>
  )
}

function TwoFactor() {
  const mfa = backend.auth?.mfa
  const [factors, setFactors] = useState<MfaFactor[]>([])
  const [enroll, setEnroll] = useState<MfaEnrollment | null>(null)
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState('')
  const load = () => mfa?.factors().then(setFactors, (e) => setMsg(authError(e)))
  useEffect(() => {
    load()
  }, [])
  if (!mfa) return null

  // cada acción muestra un mensaje claro si falla
  const run = async (action: () => Promise<void>) => {
    try {
      await action()
    } catch (e) {
      setMsg(authError(e))
    }
  }
  const start = () =>
    run(async () => {
      setMsg('')
      setEnroll(await mfa.enroll())
    })
  const verify = (e: React.FormEvent) => {
    e.preventDefault()
    return run(async () => {
      if (!enroll) return
      await mfa.verify(enroll.id, code)
      setEnroll(null)
      setCode('')
      setMsg('Verificación en dos pasos activada.')
      await load()
    })
  }
  const remove = (id: string) =>
    run(async () => {
      await mfa.unenroll(id)
      await load()
    })

  return (
    <Box icon={<ShieldCheck size={16} />} title="Verificación en dos pasos">
      <p className="text-xs muted">
        {factors.length
          ? 'Activada: al entrar te pediremos el código de tu app de autenticación. Tus datos no se pueden leer sin ese código.'
          : 'Añade un código de una app de autenticación (Google Authenticator, Microsoft Authenticator, 1Password…) además de la contraseña.'}
      </p>
      {factors.map((f) => (
        <div key={f.id} className="flex items-center justify-between text-sm">
          <span>{f.name || 'App de autenticación'}</span>
          <button className="text-rose-600" onClick={() => remove(f.id)}>Quitar</button>
        </div>
      ))}
      {factors.length === 1 && <p className="text-xs muted">Consejo: añade una segunda app (por ejemplo en otro móvil) como respaldo por si pierdes la primera.</p>}
      {!enroll ? (
        <button className="text-sm text-indigo-600 dark:text-indigo-400" onClick={start}>{factors.length ? 'Añadir otra app' : 'Activar'}</button>
      ) : (
        <form className="space-y-2" onSubmit={verify}>
          <p className="text-xs">Escanea el código con tu app y escribe el código de 6 dígitos que te muestra.</p>
          <img src={enroll.qr} alt="Código QR para la app de autenticación" className="mx-auto h-44 w-44 rounded-lg bg-white p-2" />
          <p className="break-all text-center font-mono text-xs muted">{enroll.secret}</p>
          <input className="input text-center tracking-[0.3em] tabular-nums" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Código de 6 dígitos" />
          <button className="btn-primary w-full" disabled={code.length !== 6}>Verificar y activar</button>
        </form>
      )}
      {msg && <p className="text-sm muted">{msg}</p>}
    </Box>
  )
}

function DeleteAccount() {
  const { signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [msg, setMsg] = useState('')
  if (!backend.auth) return null
  async function del() {
    try {
      await backend.auth!.deleteAccount()
    } catch (e) {
      return setMsg(authError(e))
    }
    await signOut('Tu cuenta y todos tus datos se han borrado.')
  }
  return (
    <Box icon={<Trash2 size={16} />} title="Borrar mi cuenta">
      {!open ? (
        <button className="text-sm text-rose-600" onClick={() => setOpen(true)}>Borrar la cuenta y todos mis datos</button>
      ) : (
        <div className="space-y-2">
          <p className="text-xs muted">Se borran para siempre tu cuenta, tus movimientos y tu patrimonio. Si quieres conservar algo, exporta antes tus datos en Ajustes. Escribe BORRAR para confirmar.</p>
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} aria-label="Escribe BORRAR para confirmar" />
          <button className="btn-danger w-full" disabled={text !== 'BORRAR'} onClick={del}>Borrar definitivamente</button>
          {msg && <p className="text-sm text-rose-600">{msg}</p>}
        </div>
      )}
    </Box>
  )
}
