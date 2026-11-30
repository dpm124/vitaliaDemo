# Seguridad de Vitalia

Qué protege la app, dónde está cada control y qué hay que activar en el panel de Supabase. Todo funciona en planes gratuitos; lo que solo existe en planes de pago se indica al final.

## Arquitectura

La web (React) no tiene privilegios: habla con Supabase usando la *anon key*, que es pública por diseño. La seguridad la aplica el servidor:

1. **Supabase Auth** emite un token firmado (JWT) por sesión. Contraseñas con bcrypt gestionadas por Supabase.
2. **PostgreSQL con Row Level Security** decide en cada consulta qué filas puede tocar ese token.
3. **El hosting** (hoy Cloudflare Workers) sirve la web solo por HTTPS con las cabeceras de seguridad de `public/_headers`.

Nunca se usa la clave `service_role` en la web ni se guarda en el repositorio.

## Controles implementados

| Área | Control | Dónde |
|---|---|---|
| Aislamiento entre usuarios | RLS en todas las tablas: solo `user_id = auth.uid()`, solo para el rol `authenticated`; `anon` sin permisos | `supabase/*.sql` (núcleo, Economía, Salud, Uni y Eventos) |
| Integridad entre usuarios | Claves foráneas compuestas `(id, user_id)`: no se puede enlazar un movimiento, saldo, historial o serie del gimnasio con datos de otro usuario aunque se conozca su id | `supabase/economy.sql`, `supabase/health.sql` |
| Validación en servidor | `CHECK` de tipos, longitudes (60/200/300), importes (0…1e9), fechas, colores y meses; en Salud, repeticiones (0…1000), kilos (0…1000), peso corporal (20…400), vasos (0…50), un entreno y un registro diario por día | `supabase/economy.sql`, `supabase/health.sql` |
| Validación en cliente | Formularios con `maxLength`; importación JSON validada campo a campo con los mismos límites y máximo 5 MB | `src/modules/economy/validate.ts`, `src/modules/health/validate.ts` |
| Copia a Google Sheets (Salud) | Función `health_export` de **solo lectura** con una clave personal de 256 bits que genera la app y se enseña una vez; en la base de datos solo se guarda su huella SHA-256. Devuelve solo los datos de salud del dueño de la clave; se cambia o revoca al momento en Ajustes; registra la última lectura. El script del Sheet guarda la clave en las propiedades de **usuario** (no las ve quien edite el Sheet) | `supabase/health.sql`, `src/modules/health/sync.ts`, [docs/salud-google-sheets.md](docs/salud-google-sheets.md) |
| Contraseñas | Mínimo 12 caracteres con minúsculas, mayúsculas, números y símbolos (los mismos que cuenta Supabase), lista de contraseñas comunes, sin el email dentro, máximo 72 (límite de bcrypt). La app dice exactamente qué falta | `src/core/password.ts` + ajustes de Supabase (abajo) |
| Registro | Cuenta inactiva hasta confirmar el email; mismo mensaje exista o no la cuenta | `src/core/Login.tsx` + *Confirm email* en Supabase |
| Fuerza bruta | Límites de Supabase Auth por IP para login, registro, OTP y verificación; mensajes "Demasiados intentos" | Supabase *Rate limits* |
| Verificación en dos pasos | TOTP (app de autenticación) opcional por usuario. Si la activa, **la base de datos** exige sesión `aal2` para leer o escribir sus datos (política restrictiva `mfa_if_enabled`) | `src/core/Account.tsx`, `private.mfa_ok()` (esquema no expuesto por la API) |
| Sesión | Cierre automático tras 30 min sin uso (también si la app estuvo cerrada más tiempo); cerrar sesión invalida en el servidor todas las sesiones (`scope: global`); cambio de contraseña cierra todas las sesiones; tokens de refresco rotativos | `src/core/auth.tsx` |
| Recuperación de contraseña | Enlace de un solo uso y caducidad corta (Supabase), misma respuesta exista o no el email, la nueva contraseña pasa la política | `src/core/Login.tsx` |
| Errores | Mensajes genéricos; nunca se muestran errores internos de la base de datos en el login | `src/core/errors.ts` |
| XSS | React escapa todo; no se usa `dangerouslySetInnerHTML`; CSP estricta sin scripts en línea | `public/_headers` |
| Cabeceras | HSTS (2 años, preload), CSP, `X-Content-Type-Options`, `X-Frame-Options: DENY` + `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy`, COOP | `public/_headers` |
| Privacidad (RGPD) | Exportar todos los datos (JSON); borrar la cuenta y todos los datos en cascada (exige 2FA si está activada) | Ajustes, `public.delete_my_account()` |
| Secretos | `.env*` ignorado por git; solo URL y anon key, ambas públicas; Semgrep busca secretos en cada PR | `.gitignore`, CI |
| Calidad continua | CI en cada PR: tipos, lint, 60 tests con cobertura mínima forzada (80 % en lógica), build, `npm audit` (alto/crítico), pruebas de RLS en PostgreSQL real, Semgrep (OWASP, React, TypeScript, secretos). Dependabot semanal | `.github/workflows/ci.yml`, `.github/dependabot.yml` |

Las pruebas de la base de datos (`supabase/tests/rls_test.sql`) comprueban, entre otras cosas: que un usuario no ve ni modifica datos de otro (también en Salud), que la clave de Google Sheets solo lee los datos de su dueño y que una clave inventada no lee nada, que no puede enlazar sus filas a las de otro, que sin sesión no hay acceso, que con 2FA activada una sesión sin verificar no ve nada, y que borrar la cuenta borra todo lo suyo y nada de los demás.

## Demo pública

La demo (`npm run build`) no usa Supabase ni cuentas. Sus datos son inventados (`demo/seed.json`) y viven solo en la memoria de la pestaña (`src/core/backend/demo.ts`): no se escriben en `localStorage` ni se envían a ningún servidor, y al recargar vuelven los de partida. Tiene las mismas cabeceras de seguridad que la app completa.

## Ajustes que hay que activar en Supabase (plan Free)

**Authentication → Sign In / Providers**
- Email: *Confirm email* activado. *Secure password change* activado. *Secure email change* activado.
- Google: activado con tu Client ID y Secret.
- *Allow new users to sign up*: activado (o desactivado si solo vas a usarla tú).

**Authentication → Policies (o Passwords)**
- *Minimum password length*: **12**.
- *Password requirements*: **Lowercase, uppercase letters, digits and symbols** (la misma regla que comprueba la app).
- *Prevent use of leaked passwords*: solo existe en planes de pago; la app ya rechaza las contraseñas más comunes.

**Authentication → Multi-Factor**
- *TOTP (App Authenticator)*: **Enabled**.

**Authentication → Sessions / JWT**
- *JWT expiry*: 3600 s (1 hora) o menos.
- *Refresh token rotation*: activado (por defecto) con *reuse interval* 10 s.

**Authentication → Rate Limits**: deja los valores por defecto o bájalos (p. ej. 30 inicios de sesión y verificaciones por 5 minutos e IP).

**Authentication → URL Configuration**: *Site URL* y *Redirect URLs* solo con el dominio de tu web, p. ej. `https://econom.<tu-cuenta>.workers.dev` (nada de comodines como `*`).

**Authentication → Email**: *Email OTP expiration* 900 s (15 min) para que los enlaces de confirmación y recuperación caduquen pronto.

**Correo**: el servidor de correo incluido en Supabase solo envía a los miembros de tu organización y con un límite bajo por hora. Para que otras personas se registren con email y contraseña hace falta un SMTP propio (hay opciones gratuitas, p. ej. Brevo). Entrar con Google no necesita correo.

**Database**: no crees tablas nuevas sin RLS. Supabase avisa en *Advisors → Security*; revísalo tras cada cambio de esquema.

## Limitaciones conocidas

- La sesión se guarda en el almacenamiento del navegador (no en una cookie `HttpOnly`), que es como funciona Supabase en una web sin servidor propio. Lo mitiga la CSP estricta (sin scripts en línea ni de terceros).
- El cierre por inactividad se aplica en la app; el límite de inactividad **en el servidor**, la protección contra contraseñas filtradas (HaveIBeenPwned) y las copias de seguridad diarias descargables son de planes de pago de Supabase.
- Supabase no genera códigos de respaldo para la 2FA: se recomienda registrar dos apps de autenticación. Si se pierden ambas, el administrador del proyecto puede quitar el factor desde el panel.
- El correo por defecto de Supabase tiene un límite bajo de envíos por hora; para más usuarios conviene configurar un SMTP propio gratuito.
- La copia a Google Sheets saca los datos de salud de Econom a tu cuenta de Google: desde ese momento también los protege Google (y quien tenga acceso a ese Sheet). Está desactivada hasta que creas la clave.
- Los datos financieros y de salud no se cifran campo a campo: los protege RLS y el cifrado en disco de Supabase (AES-256).

## Cómo comprobarlo

```bash
npm run typecheck && npm run lint && npm run coverage && npm run build
# Base de datos (PostgreSQL 15+ local o en Docker):
PGHOST=localhost PGUSER=postgres supabase/tests/run.sh
```
