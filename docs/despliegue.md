# Despliegue y configuración

Hay dos formas de publicar la web:

| Qué | Build command | Necesita |
|---|---|---|
| **Demo pública** (sin cuentas, datos inventados) | `npm run build` (o `npm run build:demo`) | Nada más |
| **App completa** (cuentas, 2FA, datos en la nube) | `npm run build:app` | Un proyecto de Supabase con los SQL de `supabase/` y las variables `VITE_*` |

## Variables de entorno

Se leen **al compilar** (Vite las mete en la web). Si cambias una, hay que volver a desplegar.

| Nombre | Obligatoria | Qué es | Dónde se saca |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Sí (si no, modo local) | `https://<ref>.supabase.co` | Supabase → Project Settings → API |
| `VITE_SUPABASE_ANON_KEY` | Sí (si no, modo local) | Clave pública (`sb_publishable_…` o *anon public*) | Supabase → Project Settings → API |
| `VITE_OAUTH_PROVIDERS` | No | Botones "Continuar con…"; por defecto `google`; vacío los quita | — |
| `VITE_CONTACT_EMAIL` | No | Email de contacto en `/privacidad`; si falta no se muestra | — |
| `DEMO`, `DEMO_SEED` | No (solo build de demo) | `DEMO=1` genera la demo sin backend; `DEMO_SEED` = ruta al JSON de datos inventados (`npm run build:demo` usa `demo/seed.json`) | — |

- En local: copia `.env.example` a `.env.local` (ignorado por git).
- En Cloudflare: **Settings → Build → Build variables and secrets** (no en *Variables and Secrets* del Worker, que son de ejecución y Vite no las ve).
- **Nunca** pongas la clave `service_role` en ninguna variable `VITE_*`.

## Cloudflare Workers (hosting de la web)

`wrangler.jsonc` publica `./dist` como ficheros estáticos, devuelve `index.html` en cualquier ruta (SPA) y sin URLs de vista previa públicas. `public/_headers` pone las cabeceras de seguridad (CSP, HSTS…).

Montarlo desde cero:

1. Cuenta gratuita en https://dash.cloudflare.com/sign-up (no pide tarjeta).
2. **Compute → Workers & Pages → Create application → Import a repository**. Conecta GitHub dando acceso solo a este repositorio.
3. Ajustes:
   - *Project name*: el mismo que `name` en `wrangler.jsonc`.
   - *Build command*: `npm run build` para la demo (sin variables) o `npm run build:app` para la app completa. *Deploy command*: `npx wrangler deploy`. *Root directory*: `/`.
   - *Build variables and secrets*: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (y las opcionales).
   - *Branch control*: producción = `main`.
4. Despliega. Cada fusión a `main` vuelve a publicar sola.
5. No actives *Web Analytics*: añade un script que la CSP bloquea y la política de privacidad dice que no hay analítica.

**Builds de vista previa** (ramas que no son `main`): en este proyecto siguen activos y fallan (en rojo en los PR) porque ejecutan `npx wrangler preview`, que pide un bloque `previews` en `wrangler.jsonc`. No afectan a producción y se pueden ignorar. Para quitarlos: *Settings → Build → Branch control → Enable Preview Builds* desmarcado (no siempre aparece la opción en el panel).

Si cambias el dominio, actualiza también *Site URL* y *Redirect URLs* de Supabase. Otro hosting estático también sirve (ver al final).

## Supabase (cuentas y base de datos)

1. Cuenta en https://supabase.com y proyecto nuevo, plan **Free**, región cercana (hoy París).
2. **SQL Editor**: ejecuta en orden `supabase/core.sql`, `economy.sql`, `health.sql`, `uni.sql`, `events.sql` ([supabase/README.md](../supabase/README.md)).
3. **Project Settings → API**: copia *Project URL* y la clave pública a las variables de arriba.
4. **Authentication → URL Configuration**: *Site URL* = la URL de la web; *Redirect URLs* = la misma URL (sin comodines). Si falta, el login con Google vuelve a `http://localhost:3000`.
5. **Authentication → Sign In / Providers**: Email con *Confirm email*, *Secure password change* y *Secure email change*; Google activado (paso siguiente).
6. **Authentication → Policies / Passwords**: longitud mínima **12** y *Lowercase, uppercase letters, digits and symbols*.
7. **Authentication → Multi-Factor**: *TOTP (App Authenticator)* **Enabled** (la 2FA es opcional para cada usuario; si la activa, la base de datos la exige).
8. Resto de ajustes (JWT, rate limits, caducidad de enlaces): [SECURITY.md](../SECURITY.md#ajustes-que-hay-que-activar-en-supabase-plan-free).
9. Revisa **Advisors → Security** tras cada cambio de esquema.

Limitaciones del plan Free:
- El proyecto se **pausa tras 7 días sin uso**; se reactiva desde el panel sin perder datos.
- El correo incluido solo envía a miembros de la organización de Supabase y con límite bajo: para que otras personas se registren con email y contraseña hace falta un **SMTP propio** gratuito (p. ej. Brevo), en *Authentication → Emails → SMTP Settings*. Entrar con Google no lo necesita. **Pendiente.**

## Google (login con Google)

1. https://console.cloud.google.com → proyecto (hoy `econom`).
2. **APIs y servicios → Pantalla de consentimiento OAuth**: tipo *Externo*.
3. **Credenciales → Crear → ID de cliente OAuth → Aplicación web**. *URI de redirección autorizado*: `https://<ref>.supabase.co/auth/v1/callback`.
4. En Supabase, **Authentication → Providers → Google**: activa y pega *Client ID* y *Client secret* (el secreto vive solo en Supabase, nunca en el repo).
5. Mientras la app esté en **Prueba**, solo pueden entrar los *usuarios de prueba* añadidos en la pantalla de consentimiento. Para abrirla a todos hay que **publicarla**, y Google pide una página principal (la URL de la web) y la política de privacidad (`<URL>/privacidad`, ya existe).

## PWA (instalar en el móvil)

- `public/manifest.webmanifest` (nombre Vitalia, iconos 192 y 512, `display: standalone`) e iconos en `public/icons/` (incluye `apple-touch-icon.png` y versiones `maskable` con margen). Tras cambiar el icono, en iPhone hay que quitar el acceso directo de la pantalla de inicio y volver a añadirlo para verlo.
- iPhone: abrir la web en Safari → Compartir → *Añadir a pantalla de inicio*. Android: Chrome → *Instalar app*.
- No hay *service worker* (no funciona sin conexión). Es una mejora posible.

## APK de Android con Capacitor (futuro, no hecho)

Plan acordado, sin coste:
1. `npm install @capacitor/core @capacitor/cli @capacitor/android` y `npx cap init Vitalia <id.de.app> --web-dir dist`.
2. `npm run build && npx cap add android && npx cap sync`.
3. Abrir `android/` en Android Studio (gratis) y generar el APK firmado (*Build → Generate Signed Bundle / APK*). La clave de firma **no** se sube al repo.
4. Login con Google dentro de la app: añadir la URL de esquema propio de la app a *Redirect URLs* de Supabase y gestionar el *deep link* (o usar solo email + contraseña).
5. Revisar la CSP (`public/_headers` no aplica dentro del APK) y los orígenes permitidos.

Publicar en Google Play tiene una cuota de alta de pago, que choca con la regla de coste cero: está sin decidir (alternativa gratis: instalar el APK directamente).

## Otro hosting

La web es estática. Cualquier hosting vale si: compila con `npm run build` y publica `dist`; tiene las mismas variables de build; sirve `index.html` en cualquier ruta que no sea un fichero (Netlify: `public/_redirects` con `/* /index.html 200`; Vercel: *rewrite* en `vercel.json`); y aplica las cabeceras de `public/_headers` (Cloudflare Pages y Netlify lo leen tal cual).
