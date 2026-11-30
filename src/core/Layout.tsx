import { useEffect, useState, type CSSProperties } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Download, LayoutGrid, Monitor, Moon, Sun } from 'lucide-react'
import type { AppModule } from './modules'
import { useTheme, type Theme } from './theme'
import { useAuth } from './auth'
import { isLocal } from './backend'
import { Sheet } from './ui'
import { AccountSecurity } from './Account'
import { DownloadEverything, ModuleDownload } from './DataDownload'

const DEFAULT_ACCENT = { from: '#44ade0', to: '#1674ad' }
export const APP_NAME = 'Vitalia'

export function ModuleLayout({ mod }: { mod: AppModule }) {
  const { user } = useAuth()
  const [menu, setMenu] = useState(false)
  // la pestaña del navegador (y el icono) dicen en qué módulo estás
  useEffect(() => {
    document.title = `${mod.name} · ${APP_NAME}`
    return setTabIcon(mod.logo)
  }, [mod])
  const Provider = mod.Provider ?? Passthrough
  const to = (p: string) => (p ? `${mod.base}/${p}` : mod.base)
  const accent = mod.accent ?? DEFAULT_ACCENT

  return (
    <Provider>
      <div data-module={mod.id}>
        <Backdrop accent={accent} />
        <div className="mx-auto flex min-h-screen max-w-5xl">
          {/* Barra lateral (escritorio) */}
          <aside className="no-print sticky top-0 hidden h-screen w-56 shrink-0 flex-col gap-1 p-4 md:flex">
            <ModuleButton mod={mod} className="mb-4" />
            {mod.nav.map((n) => (
              <NavLink
                key={n.path}
                to={to(n.path)}
                end={n.path === ''}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2 font-medium ${isActive ? 'bg-white text-indigo-700 shadow-xs ring-1 ring-indigo-100 dark:bg-indigo-950 dark:text-indigo-300 dark:ring-0' : 'muted hover:bg-white/70 dark:hover:bg-slate-900'}`
                }
              >
                <n.icon size={18} /> {n.label}
              </NavLink>
            ))}
            <div className="flex-1" />
            <ThemeChoice compact />
            <button className="flex items-center gap-3 rounded-xl px-3 py-2 text-left text-sm muted hover:bg-white/70 dark:hover:bg-slate-900" onClick={() => setMenu(true)}>
              <Avatar name={user?.name ?? ''} /> <span className="truncate">{user?.email}</span>
            </button>
          </aside>

          <div className="min-w-0 flex-1">
            {/* Cabecera (móvil) */}
            <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-2 bg-paper/80 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-md dark:bg-slate-950/90 md:hidden">
              <ModuleButton mod={mod} />
              <div className="flex items-center gap-1">
                <ThemeToggle />
                <button onClick={() => setMenu(true)} aria-label="Cuenta" className="p-1">
                  <Avatar name={user?.name ?? ''} />
                </button>
              </div>
            </header>
            <main className="px-4 pb-28 pt-2 md:pb-10 md:pt-6">
              {isLocal && (
                <div className="no-print mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                  {__DEMO__ ? 'Versión de prueba con datos inventados y sin inicio de sesión (la versión real pide cuenta y se puede proteger con una app de autenticación). Puedes tocarlo todo: al recargar vuelve a estar como al principio.' : 'Modo local: los datos se guardan solo en este navegador. Configura un proveedor (hoy Supabase) para tener cuentas y sincronizar.'}
                </div>
              )}
              <Outlet />
            </main>
          </div>

          {/* Barra inferior (móvil) */}
          <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-[#e6dfd2] bg-[#fffdf9]/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 md:hidden">
            <div className="mx-auto flex max-w-md">
              {mod.nav.map((n) => (
                <NavLink
                  key={n.path}
                  to={to(n.path)}
                  end={n.path === ''}
                  className={({ isActive }) => `group flex flex-1 flex-col items-center gap-0.5 py-1.5 text-[11px] font-medium ${isActive ? 'text-indigo-700 dark:text-indigo-300' : 'muted'}`}
                >
                  <span className={`rounded-full ${mod.nav.length > 6 ? 'px-2.5' : 'px-4'} py-1 transition group-aria-[current=page]:bg-indigo-100 dark:group-aria-[current=page]:bg-indigo-950`}>
                    <n.icon size={22} />
                  </span>
                  {n.label}
                </NavLink>
              ))}
            </div>
          </nav>
        </div>

        <AccountSheet open={menu} onClose={() => setMenu(false)} mod={mod} />
      </div>
    </Provider>
  )
}

/** Logo de un módulo: su SVG o, si no tiene, su icono sobre sus colores */
export function ModuleLogo({ mod, className = 'h-8 w-8' }: { mod: AppModule; className?: string }) {
  if (mod.logo) return <img src={mod.logo} alt="" className={`${className} shrink-0`} />
  const a = mod.accent ?? DEFAULT_ACCENT
  return (
    <span className={`${className} inline-flex shrink-0 items-center justify-center rounded-[25%] text-white`} style={{ background: `linear-gradient(135deg, ${a.from}, ${a.to})` } as CSSProperties}>
      <mod.icon className="h-3/5 w-3/5" strokeWidth={2.25} />
    </span>
  )
}

/** Logo y nombre del módulo abierto: al tocarlo se vuelve al menú de inicio para elegir otra área */
function ModuleButton({ mod, className = '' }: { mod: AppModule; className?: string }) {
  return (
    <Link
      to="/"
      className={`-ml-1 flex min-w-0 items-center gap-2 rounded-xl px-1 py-0.5 transition hover:bg-white/70 active:scale-[.98] dark:hover:bg-slate-900 ${className}`}
      aria-label={`${mod.name}. Volver al menú de ${APP_NAME}`}
      title={`Menú de ${APP_NAME}`}
    >
      <ModuleLogo mod={mod} />
      <span className="block min-w-0 truncate font-display text-xl font-semibold leading-tight">{mod.name}</span>
      <LayoutGrid size={16} className="shrink-0 muted" aria-hidden />
    </Link>
  )
}

/** Datos de la cuenta, apariencia, descargar tus datos y seguridad (desde el avatar, en todas las pantallas) */
export function AccountSheet({ open, onClose, mod }: { open: boolean; onClose: () => void; mod?: AppModule }) {
  const { user } = useAuth()
  return (
    <Sheet open={open} onClose={onClose} title="Cuenta">
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Avatar name={user?.name ?? ''} big />
          <div className="min-w-0">
            <div className="font-semibold">{user?.name}</div>
            <div className="truncate text-sm muted">{user?.email}</div>
          </div>
        </div>
        <div>
          <div className="label">Apariencia</div>
          <ThemeChoice />
        </div>
        <MyData mod={mod} />
        {!isLocal && <AccountSecurity />}
        <p className="text-center text-xs muted">
          <Link to="/privacidad" className="underline" onClick={onClose}>Política de privacidad</Link>
        </p>
      </div>
    </Sheet>
  )
}

/** Descargar tus datos por si acaso: los del módulo abierto y todos juntos */
function MyData({ mod }: { mod?: AppModule }) {
  return (
    <div className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Download size={16} /> Descargar mis datos
      </div>
      <p className="text-xs muted">
        La <b>copia</b> (.json) se puede volver a importar en Ajustes. El <b>Excel</b> es para verlos en una tabla. Se crean en este dispositivo y no se envían a nadie.
      </p>
      {mod?.backup && (
        <div className="space-y-1">
          <div className="text-xs font-medium">{mod.fullName ?? mod.name}</div>
          <ModuleDownload backup={mod.backup} />
        </div>
      )}
      <div className="space-y-1">
        <div className="text-xs font-medium">Todo {APP_NAME} (todas las áreas)</div>
        <DownloadEverything />
      </div>
    </div>
  )
}

/**
 * Fondo de papel con manchas de acuarela. Solo CSS: no descarga imágenes.
 * Sin `accent` (menú de inicio) lleva los colores de la marca; en un módulo, solo tonos de su color.
 */
export function Backdrop({ accent }: { accent?: { from: string; to: string } }) {
  const [a, b, c, d] = accent ? [accent.from + '80', accent.to + '55', accent.from + '44', accent.to + '33'] : ['#7cc8ec99', '#fdba7499', '#44ade033', '#fbbf2466']
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 opacity-100 dark:opacity-25"
      style={{
        background: [
          `radial-gradient(28rem 22rem at -6% 8%, ${a}, transparent 70%)`,
          `radial-gradient(22rem 18rem at 104% 0%, ${b}, transparent 70%)`,
          `radial-gradient(30rem 22rem at 106% 70%, ${c}, transparent 70%)`,
          `radial-gradient(26rem 20rem at -4% 104%, ${d}, transparent 70%)`,
        ].join(','),
      }}
    />
  )
}

const THEMES: { id: Theme; label: string; icon: typeof Sun }[] = [
  { id: 'system', label: 'Automático', icon: Monitor },
  { id: 'light', label: 'Claro', icon: Sun },
  { id: 'dark', label: 'Oscuro', icon: Moon },
]

/** Elegir modo: automático (el del móvil u ordenador), claro u oscuro */
function ThemeChoice({ compact }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme()
  return (
    <div role="radiogroup" aria-label="Apariencia" className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
      {THEMES.map((t) => (
        <button
          key={t.id}
          role="radio"
          aria-checked={theme === t.id}
          aria-label={t.label}
          title={t.label}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium transition ${theme === t.id ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-700 dark:text-indigo-300' : 'muted'}`}
          onClick={() => setTheme(t.id)}
        >
          <t.icon size={16} /> {!compact && t.label}
        </button>
      ))}
    </div>
  )
}

/** Botón rápido de la cabecera: pasa de claro a oscuro y al revés */
export function ThemeToggle() {
  const { dark, setTheme } = useTheme()
  return (
    <button
      className="rounded-full p-2 muted transition hover:bg-white/70 dark:hover:bg-slate-800"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Poner modo claro' : 'Poner modo oscuro'}
      title={dark ? 'Modo claro' : 'Modo oscuro'}
    >
      {dark ? <Sun size={20} /> : <Moon size={20} />}
    </button>
  )
}

/** Cambia el icono de la pestaña (y lo deja como estaba al salir) */
function setTabIcon(href?: string) {
  const icons = [...document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')]
  const before = icons.map((l) => [l.href, l.type] as const)
  if (href) icons.forEach((l) => ((l.href = href), (l.type = '')))
  return () => icons.forEach((l, i) => ((l.href = before[i][0]), (l.type = before[i][1])))
}

function Passthrough({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}

export function Avatar({ name, big }: { name: string; big?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-indigo-600 font-semibold text-white ${big ? 'h-12 w-12 text-lg' : 'h-8 w-8 text-sm'}`}>
      {(name || '?').slice(0, 1).toUpperCase()}
    </span>
  )
}
