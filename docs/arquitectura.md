# Arquitectura

## Visión general

```
Navegador / PWA (React + Vite, web estática)
   │  HTTPS, anon key pública + token de sesión (JWT)
   ▼
Supabase (plan Free, proyecto en París)
   ├─ Auth: email + contraseña, Google, 2FA (TOTP)
   └─ PostgreSQL con Row Level Security: cada usuario solo ve sus filas
        ▲
        │ RPC de solo lectura health_export(clave) cada hora
   Google Apps Script en el Google Sheet del usuario (opcional, módulo Salud)

Cloudflare Workers (plan Free) solo sirve los ficheros estáticos de dist/ con las cabeceras de public/_headers.
```

No hay servidor propio: toda la seguridad la pone la base de datos (RLS, `CHECK`, claves foráneas compuestas) y Supabase Auth. Ver [SECURITY.md](../SECURITY.md).

## Stack

| Pieza | Herramienta | Notas |
|---|---|---|
| Interfaz | React 19, React Router 7, TypeScript | SPA; rutas en `src/App.tsx` generadas desde los módulos |
| Compilación | Vite 8 | `npm run build` → demo en `dist/`; `npm run build:app` → app completa |
| Estilos | Tailwind CSS 4 (PostCSS) + `src/index.css` | Estilo papel/acuarela, fuentes Fredoka (títulos) e Inter (texto) desde Google Fonts |
| Gráficas | Recharts | Progreso de Salud, patrimonio, crecimiento de Eventos |
| Iconos | lucide-react | Iconos de las pestañas; los logos de marca son imágenes en `public/brand/` |
| Backend | Supabase (`@supabase/supabase-js`) | Solo se usa en `src/core/backend/supabase.ts` |
| Tests | Vitest + cobertura v8 | Lógica de negocio y validación (`*.test.ts`) |
| Lint | oxlint | `npm run lint` |
| Hosting | Cloudflare Workers (assets estáticos) | `wrangler.jsonc` |

## Puertos y adaptadores (`src/core/backend/`)

El resto de la app no sabe qué proveedor hay detrás:

- `types.ts`: el **contrato** (`Backend`, `AuthPort`, `MfaPort`, `Repo`, códigos de error `BackendErrorCode`).
- `supabase.ts`: adaptador de Supabase. Único archivo que importa `@supabase/supabase-js`.
- `local.ts`: adaptador local (sin cuentas, datos en `localStorage`). Se usa si faltan `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` y en la demo.
- `index.ts`: **elige** el adaptador. Es el único sitio que se toca para cambiar de proveedor.

Los módulos piden un repositorio con `createRepo('<prefijo>_')` (`src/core/repo.ts`) y trabajan con `list`, `insert` (con *upsert*), `update`, `remove` y un documento de ajustes por usuario. Cómo cambiar de proveedor: [cambiar-de-proveedor.md](cambiar-de-proveedor.md).

## Núcleo (`src/core/`)

| Archivo | Qué hace |
|---|---|
| `auth.tsx` | Sesión, cierre por inactividad (30 min), cierre global, estado de 2FA |
| `Login.tsx` | Entrar / registrarse (email + contraseña, Google), recuperar contraseña, reto 2FA |
| `password.ts` | Política de contraseñas (12+, minúsculas, mayúsculas, dígitos y símbolos) |
| `Account.tsx` | Cuenta: activar 2FA, cambiar contraseña, cerrar sesiones, borrar cuenta |
| `Home.tsx` | Menú de inicio en `/`: un botón por módulo, con su logo |
| `Layout.tsx` | Cabecera con el logo del módulo (vuelve al menú), barra inferior en móvil, lateral en escritorio |
| `modules.ts` | Contrato `AppModule` que cumple cada módulo |
| `theme.ts` + `public/theme-init.js` | Modo claro / oscuro / sistema (se recuerda en el navegador) |
| `Privacy.tsx` | Política de privacidad pública en `/privacidad` (la exige Google OAuth para publicar) |
| `errors.ts`, `format.ts`, `ui.tsx` | Mensajes de error genéricos, formato de euros y fechas, componentes comunes |

## Módulos (`src/modules/<id>/`)

Todos siguen la misma forma:

```
index.tsx       exporta el AppModule (nombre, ruta base, logo, colores, pestañas, rutas, Provider)
types.ts        tipos de las filas
db.ts           createRepo('<prefijo>_') y valores por defecto
store.tsx       contexto React que carga los datos del módulo y expone acciones
calc.ts         cálculos puros (con tests en <id>.test.ts)
validate.ts     validación de importaciones (mismos límites que el SQL)
importExport.ts exportar / importar JSON
backup.ts       "Descargar mis datos": copia JSON y hojas del Excel (ver descargar-datos.md)
pages/          una página por pestaña
components/     formularios y piezas del módulo
```

`src/modules/registry.ts` fija qué módulos hay y su orden en el menú de inicio (hoy: Uni, Economía, Salud, Eventos). Detalle de cada uno en [modulos.md](modulos.md).

## Marca y colores

- Nombre: **Vitalia**. Logo en 3D brillante sobre fondo azul claro (gorro de graduación verde, flecha naranja en bucle infinito, corazón rojo con mancuerna). Original en `design/vitalia-logo-original.jpg` (1024×1024, no se publica). Archivos: `public/brand/vitalia-256.webp` y `-512.webp` (recorte con esquinas redondeadas, para inicio y login); iconos en `public/icons/`: `favicon-32/64.png`, `apple-touch-icon.png` (180), `icon-192/512.png` (cuadrado opaco) e `icon-maskable-192/512.png` (logo al 78 % con margen para la zona segura de Android). Se regeneran con `python3 scripts/generar-iconos.py design/vitalia-logo-original.jpg`. Los logos de los módulos siguen en acuarela.
- Color principal de la interfaz: azul. Cada módulo tiene su propio logo (`public/brand/<modulo>-96.webp` y `-192.webp`) y sus colores (`accent` en su `index.tsx`):

| Módulo | Colores `accent` | Logo |
|---|---|---|
| Universidad | verde `#4ade80` → `#16a34a` | `uni-*.webp` |
| Economía | ámbar `#fbbf24` → naranja `#f97316` | `economia-*.webp` |
| Salud | rojo `#f87171` → `#dc2626` | `salud-*.webp` |
| Eventos | rosa `#f9a8d4` → vino `#9f1239` | `eventos-*.webp` |

## Modo demo

`npm run build:demo` (= `DEMO=1 DEMO_SEED=demo/seed.json`) genera la demo pública: sin backend ni cuentas, navegación en memoria y `base: './'` (se puede incrustar en otra página).

- Los datos son **inventados** y están en `demo/seed.json`, generado con `python3 scripts/demo_seed.py > demo/seed.json`. Nunca pongas ahí datos reales.
- Se guardan **solo en memoria** (`src/core/backend/demo.ts`): nada va a `localStorage` ni a ningún servidor; al recargar vuelven los de partida.
- Las fechas del archivo son relativas a su `anchor`: al abrir la demo se mueven para que ese día sea hoy.
