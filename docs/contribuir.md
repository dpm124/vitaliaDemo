# Cómo contribuir

## Ramas

| Rama | Para qué | Sale de | Entra en (por PR) |
|---|---|---|---|
| `main` | Producción: Cloudflare publica cada cambio | — | — |
| `develop` | Integración: lo siguiente que va a salir | `main` | `main`, como versión nueva |
| `feature/<nombre>` | Funcionalidad nueva | `develop` | `develop` |
| `fix/<nombre>` | Arreglo de algo que está en `develop` | `develop` | `develop` |
| `hotfix/<nombre>` | Arreglo urgente de algo que ya está en producción | `main` | `main` **y** `develop` |
| `chore/<nombre>` | Mantenimiento: CI, dependencias, documentación | `develop` | `develop` |

- Nunca se trabaja directamente en `main` ni en `develop`: todo entra por pull request y con la CI en verde.
- Para sacar una versión se abre un PR `develop` → `main`. Si el cambio necesita SQL nuevo, el SQL se aplica en Supabase **antes** de fusionar a `main`.
- El repo es privado en GitHub Free, que no permite proteger ramas: estas reglas son un acuerdo y GitHub no las impone.
- Algunas ramas antiguas hechas con IA se llaman `claude/…`; siguen el mismo flujo (PR a `develop`).

## Pull requests

- Título corto en español con prefijo de tipo: `feat(eventos): …`, `fix: …`, `chore: …`, `docs: …`.
- Descripción: qué cambia para el usuario, si hay **SQL que aplicar** (y cuál), y cómo se ha probado.
- Si cambia el comportamiento, una decisión o un paso manual, actualiza `docs/` en el mismo PR.

## CI (`.github/workflows/ci.yml`)

Se ejecuta en cada PR y en cada push a `main` y `develop`:

1. **App**: `npm ci`, `npm run typecheck`, `npm run lint`, `npm run coverage` (umbrales: 80 % líneas y funciones, 70 % ramas, sobre la lógica de `vitest.config.ts`), `npm run build`, `npm audit --audit-level=high --omit=dev`.
2. **Base de datos**: PostgreSQL 16 y `supabase/tests/run.sh` (aplica todos los SQL y prueba RLS, 2FA y borrado de cuenta).
3. **Semgrep**: reglas por defecto, TypeScript, React y secretos.

Los checks de Cloudflare Workers Builds en ramas que no son `main` fallan por los builds de vista previa: ignóralos (ver [despliegue.md](despliegue.md#cloudflare-workers-hosting-de-la-web)).

## Dependabot (`.github/dependabot.yml`)

PR semanales de npm y mensuales de GitHub Actions contra `develop`, con 7 días de espera tras cada publicación. Parches y menores van agrupados; cada versión **mayor** llega sola porque puede romper (Tailwind 3 → 4 rompió `main` una vez).

## Probar en local

```bash
npm install
npm run dev
npm run typecheck && npm run lint && npm run coverage && npm run build

# Base de datos (PostgreSQL 16 local con usuario postgres)
PGHOST=localhost PGUSER=postgres PGPASSWORD=postgres supabase/tests/run.sh
```

Para probar contra Supabase real, crea un proyecto **propio** de pruebas (gratis) y no uses el de producción.
