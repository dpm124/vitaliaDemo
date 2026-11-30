# Vitalia

Una app web para organizar la vida diaria de un estudiante en un solo sitio: **universidad, dinero, gimnasio y un pequeño negocio de eventos**. Cada área es un módulo independiente que se elige en el menú de inicio. Se instala en el móvil como app (PWA).

**▶ Probar la demo:** https://vitaliademo.diego-palomino1.workers.dev — sin cuenta y sin instalar nada. Los datos son inventados, se guardan solo en memoria y al recargar vuelven a estar como al principio.

La demo se salta el inicio de sesión. Lo que tiene la versión real (cuentas con Google o email, verificación en dos pasos…) está explicado en [La versión real](#la-versión-real).

<p>
  <img src="docs/capturas/inicio.webp" width="190" alt="Menú de inicio con los cuatro módulos">
  <img src="docs/capturas/economia.webp" width="190" alt="Economía: resumen del mes, liquidación y plan de ahorro">
  <img src="docs/capturas/salud.webp" width="190" alt="Salud: apuntar series del gimnasio con un toque">
  <img src="docs/capturas/uni.webp" width="190" alt="Universidad: próximos exámenes y entregas">
  <img src="docs/capturas/eventos.webp" width="190" alt="Eventos: cobros, músicos y lo libre para gastar">
</p>

## La versión real

Vitalia nació para **uso personal**: la uso a diario con mis datos reales de la universidad, mis cuentas y el gimnasio. Por eso la versión real y su repositorio de trabajo son **privados**, y aquí solo se publica una copia del código con una demo de datos inventados. Cuando tenga tiempo me gustaría prepararla para que la pueda usar cualquiera.

Lo que tiene la versión real y la demo se salta:

- **Cuentas de usuario** con Supabase Auth: entrar con **Google** o con **email y contraseña** (12 caracteres o más con minúsculas, mayúsculas, números y símbolos, y que no sea una contraseña común). Confirmación del email al registrarse y recuperación de contraseña con un enlace de un solo uso.
- **Verificación en dos pasos (2FA)** con una app de autenticación como Google Authenticator o Authy (códigos TOTP de 6 dígitos). Cada usuario decide si la activa. Si la activa, la base de datos no entrega ningún dato hasta que la sesión se verifica con el código.
- **Sesiones**: se cierran solas tras 30 minutos sin uso, y cerrar sesión o cambiar la contraseña cierra todas las sesiones abiertas.
- **Multiusuario de verdad**: cada usuario solo ve sus datos, y eso lo garantiza PostgreSQL con RLS, no la interfaz.
- **Tus datos son tuyos**: descargar todo en JSON (se puede volver a importar) o Excel, y borrar la cuenta con todos sus datos desde la propia app.
- **Copia opcional a Google Sheets** de los datos del gimnasio, de solo lectura, con una clave personal que se puede revocar en cualquier momento (en la base de datos solo se guarda su huella SHA-256).
- **Página de privacidad** que explica qué datos se guardan y dónde.
- Se **instala en el móvil** como app (PWA). Más adelante, una APK de Android con Capacitor.
- Todo en **planes gratuitos**: Supabase Free (PostgreSQL en la UE) y Cloudflare Workers Free.

## Qué hace

| Módulo | Lo principal |
|---|---|
| **Universidad** | Lo urgente primero (exámenes y entregas con cuenta atrás), calendario, horario semanal, notas con ponderaciones y plan de estudio |
| **Economía** | Varias libretas, categorías, gastos fijos automáticos, metas de ahorro e inversión (fijas o en %), patrimonio con historial y liquidación mensual con quien paga una libreta |
| **Salud y gimnasio** | Apuntar series con los mínimos toques (propone lo del último día), récords, progresión, peso corporal y checks diarios |
| **Eventos** | Cobros (señal y resto), músicos y lo que se les paga, gastos fijos, repertorio por momentos y justificantes en PDF |

Además: modo claro y oscuro, descarga de todos tus datos en JSON (reimportable) y Excel, y borrado de la cuenta.

## Seguridad

La web no tiene privilegios: la seguridad la aplica la base de datos.

- **Row Level Security (RLS)** en todas las tablas de PostgreSQL. Cada fila guarda su dueño (`user_id`) y una política compara ese dueño con el usuario del token firmado de la sesión (`auth.uid()`). Si no coinciden, la base de datos no devuelve ni deja cambiar la fila, aunque alguien llame a la API a mano. Las peticiones sin sesión (`anon`) no tienen permisos.
- **Verificación en dos pasos (TOTP)** opcional. Si un usuario la activa, una política *restrictiva* exige que su sesión esté verificada (`aal2`) para leer o escribir sus datos: con solo la contraseña no se ve nada.
- **Pruebas automáticas de RLS** en la CI (`supabase/tests/`): un usuario intenta leer, cambiar y enlazar datos de otro y tiene que fallar.
- Claves foráneas compuestas `(id, user_id)`, límites con `CHECK`, contraseñas de 12+ caracteres, cierre de sesión por inactividad y cabeceras de seguridad (CSP, HSTS, `frame-ancestors 'none'`…) en `public/_headers`.
- CI con tipos, lint, tests con cobertura mínima, `npm audit`, Semgrep y acciones fijadas por commit. Dependabot con espera de 7 días para versiones nuevas.

Detalle de cada control en [SECURITY.md](SECURITY.md).

## Cómo está hecho

- **React 19 + TypeScript + Vite**, Tailwind CSS, Recharts y jsPDF.
- **Supabase** (Auth + PostgreSQL) como backend, detrás de una capa de **puertos y adaptadores** (`src/core/backend/`): ningún módulo importa Supabase directamente, así que se puede cambiar de proveedor sin tocar los módulos.
- Cada módulo es una carpeta (`src/modules/<id>/`) más un archivo SQL repetible con tablas de prefijo propio.
- Todo en planes gratuitos: Supabase Free y Cloudflare Workers Free.

Más en [docs/arquitectura.md](docs/arquitectura.md) y [docs/base-de-datos.md](docs/base-de-datos.md).

## Probarlo en tu ordenador

Necesitas Node.js 22.

```bash
npm install
npm run dev          # http://localhost:5173, modo local: sin cuentas, datos en el navegador
```

Otras órdenes:

```bash
npm run build        # la demo pública (dist/), sin backend y con datos inventados
npm run build:app    # la app completa, que usa Supabase con las variables VITE_*
npm run typecheck && npm run lint && npm run coverage
supabase/tests/run.sh   # pruebas de RLS, necesita PostgreSQL 16 (ver docs/contribuir.md)
```

Para la versión completa con cuentas, crea un proyecto en Supabase, ejecuta los SQL de `supabase/`, copia `.env.example` a `.env.local` y compila con `npm run build:app`. Ver [docs/despliegue.md](docs/despliegue.md).

## Estructura

```
src/
  core/            login, cuenta y 2FA, menú de inicio, navegación, tema, descargas
    backend/       adaptadores: Supabase, local y demo (intercambiables)
  modules/         economy/ health/ uni/ events/  (+ registry.ts)
supabase/          SQL de cada módulo y pruebas de seguridad (RLS)
demo/seed.json     datos inventados de la demo (scripts/demo_seed.py)
public/            iconos PWA, manifest y cabeceras de seguridad
docs/              documentación
```
