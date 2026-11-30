import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { MODULES } from '../modules/registry'
import { useAuth } from './auth'
import { isLocal } from './backend'
import { AccountSheet, APP_NAME, Avatar, Backdrop, ModuleLogo, ThemeToggle } from './Layout'
import type { AppModule } from './modules'

/** Colores del trazo de acuarela de cada letra del rótulo (como en el logo) */
const LETTER_COLORS = ['#8cc63f', '#f7931e', '#fbbf24', '#fbbf24', '#fbbf24', '#f7931e', '#f97316']

/** El rótulo VITALIA con su trazo de colores */
export function BrandTitle({ className = 'text-5xl' }: { className?: string }) {
  return (
    <h1 className={`brand-title text-ink dark:text-[#f3efe6] ${className}`} aria-label={APP_NAME}>
      {APP_NAME.toUpperCase()
        .split('')
        .map((ch, i) => (
          <span key={i} aria-hidden style={{ ['--c' as string]: LETTER_COLORS[i % LETTER_COLORS.length] }}>
            {ch}
          </span>
        ))}
    </h1>
  )
}

/** El logo de Vitalia, en la resolución justa para la pantalla */
export function BrandLogo({ className = 'h-28 w-28' }: { className?: string }) {
  return (
    <img
      src="/brand/vitalia-256.webp"
      srcSet="/brand/vitalia-256.webp 256w, /brand/vitalia-512.webp 512w"
      sizes="(min-width: 640px) 144px, 112px"
      width={256}
      height={256}
      alt=""
      className={`${className} drop-shadow-[0_6px_10px_rgb(35_48_63/.18)]`}
      decoding="async"
    />
  )
}

/** Menú de inicio: un botón grande por área (Universidad, Economía, Salud y gimnasio) */
export function Home() {
  const { user } = useAuth()
  const [menu, setMenu] = useState(false)
  useEffect(() => {
    document.title = APP_NAME
  }, [])

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
      <Backdrop />
      <header className="flex items-center justify-end gap-1">
        <ThemeToggle />
        <button onClick={() => setMenu(true)} aria-label="Cuenta" className="p-1">
          <Avatar name={user?.name ?? ''} />
        </button>
      </header>

      <div className="mt-1 text-center">
        <BrandLogo className="mx-auto h-28 w-28 sm:h-36 sm:w-36" />
        <BrandTitle className="mt-1 text-5xl sm:text-6xl" />
        <p className="mt-2 text-lg text-ink/80 dark:text-slate-300">
          <b className="font-semibold text-ink dark:text-slate-100">Elige tu área</b> de gestión personal:
        </p>
      </div>

      {isLocal && (
        <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          {__DEMO__ ? 'Versión de prueba con datos inventados y sin inicio de sesión (la versión real pide cuenta y se puede proteger con una app de autenticación). Puedes tocarlo todo: al recargar vuelve a estar como al principio.' : 'Modo local: los datos se guardan solo en este navegador.'}
        </p>
      )}

      <nav aria-label="Áreas" className="mt-5 flex flex-col gap-4">
        {MODULES.map((m, i) => (
          <AreaButton key={m.id} mod={m} tilt={i % 2 ? 0.4 : -0.4} />
        ))}
      </nav>
      <AccountSheet open={menu} onClose={() => setMenu(false)} />
    </div>
  )
}

/** Botón de papel de un área, con su dibujo */
function AreaButton({ mod, tilt }: { mod: AppModule; tilt: number }) {
  const big = mod.logo?.replace('-96.', '-192.')
  return (
    <Link
      to={mod.base}
      className="card group relative flex items-center gap-4 p-4 pr-10 transition hover:-translate-y-0.5 hover:shadow-[0_2px_4px_rgb(35_48_63/.08),0_16px_30px_-14px_rgb(35_48_63/.35)] active:scale-[.98] sm:p-5"
      style={{ rotate: `${tilt}deg` }}
    >
      {mod.logo ? (
        <img src={mod.logo} srcSet={big ? `${mod.logo} 96w, ${big} 192w` : undefined} sizes="88px" width={96} height={96} alt="" className="h-20 w-20 shrink-0 sm:h-22 sm:w-22" />
      ) : (
        <ModuleLogo mod={mod} className="h-20 w-20" />
      )}
      <span className="flex-1 text-center font-display text-2xl font-bold uppercase leading-tight tracking-wide text-ink dark:text-slate-100">
        {mod.fullName ?? mod.name}
      </span>
      <ChevronRight className="absolute bottom-3 right-3 text-ink/70 transition group-hover:translate-x-0.5 dark:text-slate-400" size={22} aria-hidden />
    </Link>
  )
}
