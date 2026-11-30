import { useSyncExternalStore } from 'react'

/** Modo de color: el del sistema, o claro / oscuro elegido a mano (se recuerda en este navegador) */
export type Theme = 'system' | 'light' | 'dark'

const KEY = 'econom:theme'
const listeners = new Set<() => void>()
const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null

export function getTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY)
    return t === 'light' || t === 'dark' ? t : 'system'
  } catch {
    return 'system'
  }
}

/** ¿Se ve oscuro ahora mismo? (elegido a mano o por el sistema) */
export function isDark(t: Theme = getTheme()): boolean {
  return t === 'dark' || (t === 'system' && !!media?.matches)
}

/** Aplica el modo en <html data-theme>; las clases dark: de Tailwind lo siguen (ver index.css) */
export function applyTheme(t: Theme = getTheme()) {
  const root = document.documentElement
  if (t === 'system') delete root.dataset.theme
  else root.dataset.theme = t
}

export function setTheme(t: Theme) {
  try {
    if (t === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, t)
  } catch {
    /* sin almacenamiento: vale mientras la página esté abierta */
  }
  applyTheme(t)
  current = t
  listeners.forEach((l) => l())
}

let current: Theme = typeof window !== 'undefined' ? getTheme() : 'system'

function subscribe(l: () => void) {
  listeners.add(l)
  media?.addEventListener?.('change', l)
  return () => {
    listeners.delete(l)
    media?.removeEventListener?.('change', l)
  }
}

/** El modo elegido y si se ve oscuro; se actualiza si cambia el del sistema */
export function useTheme(): { theme: Theme; dark: boolean; setTheme: (t: Theme) => void } {
  const theme = useSyncExternalStore(subscribe, () => current, () => 'system' as Theme)
  const dark = useSyncExternalStore(subscribe, () => isDark(current), () => false)
  return { theme, dark, setTheme }
}
