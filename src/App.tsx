import { BrowserRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './core/auth'
import { Login, MfaChallenge, NewPassword } from './core/Login'
import { ModuleLayout } from './core/Layout'
import { Home } from './core/Home'
import { Privacy } from './core/Privacy'
import { MODULES } from './modules/registry'

function Gate() {
  const { user, ready, recovering, needsMfa } = useAuth()
  if (!ready) return <div className="flex min-h-screen items-center justify-center muted">Cargando…</div>
  if (recovering) return <NewPassword />
  if (!user) return <Login />
  if (needsMfa) return <MfaChallenge />
  return (
    // key = usuario: al cambiar de cuenta se descartan los datos del anterior
    <Routes key={user.id}>
      {MODULES.map((m) => (
        <Route key={m.id} path={m.base} element={<ModuleLayout mod={m} />}>
          {m.routes.map((r) => (
            <Route key={r.path} index={r.path === ''} path={r.path || undefined} element={r.element} />
          ))}
        </Route>
      ))}
      <Route path="/" element={<Home />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

// En la demo la app vive dentro de otra página: la navegación va en memoria
const Router = __DEMO__ ? MemoryRouter : BrowserRouter

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          {/* páginas públicas, sin iniciar sesión */}
          <Route path="/privacidad" element={<Privacy />} />
          <Route path="*" element={<Gate />} />
        </Routes>
      </Router>
    </AuthProvider>
  )
}
