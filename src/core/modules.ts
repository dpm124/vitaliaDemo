import type { ComponentType, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { ModuleBackup } from './download'

/**
 * Un módulo es una "mini app" dentro de Vitalia (economía, salud y gimnasio, universidad...).
 * El núcleo se encarga del login, la navegación y el cambio entre módulos.
 * Para añadir un módulo: crea src/modules/<id>/index.tsx exportando un AppModule y regístralo en src/modules/registry.ts.
 */
export interface AppModule {
  id: string
  name: string
  icon: LucideIcon
  /** Nombre largo para el menú de inicio (p. ej. "Salud y gimnasio"); si falta, se usa `name` */
  fullName?: string
  /**
   * Logo del módulo en public/ (p. ej. "/brand/salud-96.webp"); también es el icono de la pestaña.
   * Si existe la misma imagen con "-192" en vez de "-96", el menú de inicio la usa en pantallas nítidas. Sin logo se dibuja `icon` sobre `accent`.
   */
  logo?: string
  /** Colores del módulo (degradado del logo y fondo del modo claro), en hexadecimal */
  accent?: { from: string; to: string }
  /** Ruta base, p. ej. "/economia" */
  base: string
  /** Pestañas de la barra inferior (rutas relativas a base; "" = inicio del módulo) */
  nav: { path: string; label: string; icon: LucideIcon }[]
  /** Rutas del módulo (relativas a base) */
  routes: { path: string; element: ReactNode }[]
  /** Descargar los datos del usuario (copia .json y hoja de cálculo); también entra en "Descargar todo" */
  backup?: ModuleBackup
  /** Proveedor de datos del módulo (se monta solo cuando el módulo está abierto) */
  Provider?: ComponentType<{ children: ReactNode }>
}
