# Base de datos

PostgreSQL de Supabase (plan Free). El esquema completo está en `supabase/*.sql`; cómo aplicarlo y cambiarlo, en [supabase/README.md](../supabase/README.md). Este documento describe el **esquema final** (el que hay en producción).

## Reglas comunes a todas las tablas

- Columna `user_id uuid` que apunta a `auth.users` con `on delete cascade` y valor por defecto `auth.uid()`.
- **RLS activado**, `anon` sin permisos, `authenticated` con `select, insert, update, delete`, y dos políticas:
  - `own_rows`: `user_id = auth.uid()` (solo tus filas).
  - `mfa_if_enabled` (restrictiva): `private.mfa_ok()`; si el usuario tiene 2FA, la sesión debe ser `aal2`.
- Claves foráneas **compuestas** `(x_id, user_id) → (id, user_id)`: no se puede enlazar una fila con datos de otro usuario. Por eso las tablas referenciadas tienen `unique (id, user_id)`.
- `CHECK` de longitudes, importes, fechas y valores permitidos (los mismos límites que valida la app en `validate.ts`).
- Índices por `user_id` y por cada clave foránea.
- Claves primarias `uuid` con `gen_random_uuid()` (extensión `pgcrypto`). Las tablas `*_settings` tienen `user_id` como clave primaria (un documento por usuario).

## Núcleo (`core.sql`)

| Objeto | Qué es |
|---|---|
| `profiles(user_id, display_name, modules text[], updated_at)` | Perfil, se crea solo al registrarse (trigger `on_auth_user_created` → `handle_new_user()`) |
| `private.mfa_ok()` | ¿Cumple la sesión la 2FA? Esquema `private`, no expuesto por la API |
| `public.delete_my_account()` | Borra el usuario y, en cascada, todos sus datos (exige 2FA si la tiene) |

## Universidad (`uni.sql`)

| Tabla | Columnas principales |
|---|---|
| `uni_settings` | `pass_mark` (nota de aprobado) |
| `uni_subjects` | `name`, `color`, `archived` |
| `uni_classes` | `subject_id`, `weekday`, `start_time`, `end_time`, `kind` (`teoria`/`lab`), `room` |
| `uni_tasks` | `subject_id`, `due_date`, `kind` (`entrega`/`examen`), `category`, `title`, `done`, `note` |
| `uni_grade_parts` | `subject_id`, `name`, `weight`, `grade`, `position` |
| `uni_plan` | `subject_id`, `date`, `text`, `done` (plan de estudio diario) |

## Economía (`economy.sql`)

| Tabla | Columnas principales |
|---|---|
| `econ_settings` | `savings_mode`/`invest_mode` (`fixed`/`percent`), `savings_value`, `invest_value`, `currency` (EUR) |
| `econ_economies` | Libretas: `name`, `color`, `settlement` (tiene liquidación), `settlement_label`, `sort` |
| `econ_categories` | `name`, `kind` (`expense`/`income`), `color`, `icon`, `sort`, `archived` |
| `econ_recurring` | Recurrentes: `economy_id`, `kind`, `description`, `category_id`, `amount`, `day`, `start_month`, `end_month`, `last_month`, `active` |
| `econ_transactions` | `economy_id`, `kind`, `date`, `description`, `category_id`, `amount`, `is_fixed`, `recurring_id`, `is_debt_payment` (ingreso que paga deuda de meses anteriores: no cuenta en el mes, sí en la liquidación) |
| `econ_entities` | Entidades del patrimonio: `name`, `notes`, `sort` |
| `econ_positions` | `entity_id`, `type` (`cash`/`current`/`savings`/`investment`), `label`, `balance`, `notes`, `updated_at` |
| `econ_snapshots` | Historial de saldos: `position_id`, `date`, `balance` (`unique(position_id, date)`) |

## Salud (`health.sql`)

| Tabla | Columnas principales |
|---|---|
| `health_settings` | `water_glass_ml`, `water_goal` |
| `health_exercises` | `name`, `muscle`, `mode` (`weight`/`assisted`/`reps`), `step`, `archived` |
| `health_sessions` | Un entreno por día: `date` (`unique(user_id, date)`), `note` |
| `health_sets` | `session_id`, `exercise_id`, `position`, `reps`, `weight`, `note` |
| `health_weights` | Peso corporal: `date` (único por día), `kg`, `note` |
| `health_daily` | Checks del día: `date` (único), `creatine`, `pill`, `insulin`, `water` (vasos) |
| `health_export` | Clave de Google Sheets: `token_hash` (SHA-256, nunca la clave), `last_used_at` |

Función `public.health_export(p_token text) returns jsonb` (*security definer*, **solo lectura**): busca al dueño por la huella de la clave y devuelve sus ajustes, series y registros diarios. La usa el Apps Script ([salud-google-sheets.md](salud-google-sheets.md)).

## Eventos (`events.sql`)

| Tabla | Columnas principales |
|---|---|
| `evt_events` | `name`, `event_date`, `total`, `note`, `place`, `phone`, `requirements`, `econ_tx_id`, `econ_amount` |
| `evt_payments` | `event_id`, `amount`, `date`, `label`, `received` (`false` = pago previsto) |
| `evt_musicians` | `name`, `instruments`, `origin`, `phone` |
| `evt_event_musicians` | `event_id`, `musician_id` (`unique` por pareja), `fee`, `paid_out` |
| `evt_expenses` | `event_id` (vacío = gasto general), `date`, `concept`, `amount`, `econ_tx_id` |
| `evt_profile` | Uno por usuario: `issuer_name`, `issuer_id`, `city`, `pay_info`, `logo` y `signature` (imágenes pequeñas en data URL, como mucho ~400 KB) |
| `evt_documents` | `event_id` (opcional, se queda vacío si se borra el evento), `kind` (`receipt` justificante / `deposit` petición de señal), `number` (`2026-001`), `title`, `data` (jsonb con todos los campos editables) |
| `evt_tags` | Etiquetas de evento: `name`, `color` (nombre de color de `src/modules/events/tags.ts`, p. ej. `rose`) |
| `evt_event_tags` | `event_id`, `tag_id` (`unique` por pareja; se borra con el evento o la etiqueta) |
| `evt_songs` | Repertorio: `title`, `author`, `moment` (momento habitual o vacío), `note`, `folder_id` (carpeta opcional; se queda vacía si se borra la carpeta) |
| `evt_song_folders` | Carpetas de canciones: `name`, `color` |
| `evt_event_songs` | Canciones de cada evento: `event_id`, `song_id`, `moment` (`entrada`, `ceremonia`, `salida`, `coctel`, `banquete`, `baile`, `otro`), `position` (orden dentro del momento) |

`econ_tx_id` guarda el id del movimiento creado en `econ_transactions` al pasar dinero a Economía. No tiene clave foránea a propósito: los módulos son independientes y Eventos funciona aunque se borre ese movimiento.

## Reglas para tablas nuevas

Copia el patrón de cualquier archivo de módulo (el bloque `do $$ … foreach t in array … loop` de `health.sql` o `uni.sql` aplica RLS, permisos y políticas a una lista de tablas). Cada tabla nueva necesita:

1. `user_id … references auth.users on delete cascade default auth.uid()`.
2. RLS + `own_rows` + `mfa_if_enabled`, `revoke all … from anon`.
3. `unique (id, user_id)` si otras tablas la referencian, y claves foráneas compuestas.
4. `CHECK` de límites.
5. Índice por `user_id` (o un `unique` que empiece por `user_id`) y por cada clave foránea.
6. Una prueba en `supabase/tests/rls_test.sql`.

## Copias de seguridad

El plan Free no da copias descargables. Cada usuario puede exportar sus datos en JSON desde *Ajustes → Tus datos → Exportar* de Economía, Salud y Uni (Eventos aún no tiene exportar). Para una copia completa de la base de datos, el dueño del proyecto puede usar `pg_dump` con la cadena de conexión de *Supabase → Project Settings → Database* (no la subas al repo).
