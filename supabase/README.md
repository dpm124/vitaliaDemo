# SQL de Supabase

Cada archivo crea (o pone al día) el esquema de un módulo. Son **migraciones repetibles**: se pueden ejecutar tantas veces como haga falta, sobre una base de datos vacía o sobre una que ya los tenía, y el resultado es el mismo esquema final. No borran datos.

## Orden

| # | Archivo | Crea | Depende de |
|---|---|---|---|
| 1 | `core.sql` | `profiles`, esquema `private`, `private.mfa_ok()`, alta automática de perfil, `delete_my_account()` | — |
| 2 | `economy.sql` | tablas `econ_*` | 1 |
| 3 | `health.sql` | tablas `health_*`, `health_export` y la función `health_export(token)` | 1 |
| 4 | `uni.sql` | tablas `uni_*` | 1 |
| 5 | `events.sql` | tablas `evt_*` (y columnas añadidas por fases al final) | 1 (guarda ids de `econ_transactions`, sin clave foránea) |

**Base de datos nueva**: en *Supabase → SQL Editor* pega y ejecuta cada archivo, en este orden.
**Base de datos existente**: vuelve a ejecutar el archivo del módulo que cambió; las partes que ya estaban no hacen nada.

El esquema resultante está descrito en [docs/base-de-datos.md](../docs/base-de-datos.md).

## Cómo cambiar el esquema

1. Edita **solo** el archivo del módulo. Para una tabla nueva, `create table if not exists …`; para una columna nueva en una tabla existente, añade al final `alter table public.<t> add column if not exists …` (no la metas dentro del `create table`, porque en bases existentes no se aplicaría).
2. Mantén la seguridad: RLS, políticas `own_rows` y `mfa_if_enabled`, `CHECK` de límites, clave foránea compuesta `(id, user_id)`, índice por `user_id` (reglas en [docs/base-de-datos.md](../docs/base-de-datos.md#reglas-para-tablas-nuevas)).
3. Añade una prueba a `tests/rls_test.sql` y ejecuta `tests/run.sh` (también lo hace la CI).
4. En producción: pega en el SQL Editor **el archivo completo del módulo** (repetible) o un único script combinado. Nunca varios trozos que dependan del orden.
5. Después, revisa *Supabase → Advisors → Security*.

## Pruebas

`tests/run.sh` crea una base `econom_test` en un PostgreSQL local, carga `tests/supabase_stub.sql` (imita `auth.uid()`, `auth.jwt()`, `auth.users` y los roles de Supabase), aplica los cinco archivos y ejecuta `tests/rls_test.sql`.

```bash
PGHOST=localhost PGUSER=postgres PGPASSWORD=postgres supabase/tests/run.sh
```
