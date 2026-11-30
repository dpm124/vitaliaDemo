# Descargar mis datos

Cada usuario puede descargar **sus** datos en cualquier momento, por si acaso (copia de seguridad) o para llevárselos a otro sitio.

## Dónde está

- **Desde cualquier pantalla**: toca tu avatar (arriba a la derecha; en ordenador, abajo a la izquierda) → *Descargar mis datos*.
  - Dentro de un módulo: botones para **ese módulo** y para **todo Vitalia**.
  - En el menú de inicio: solo *todo Vitalia*.
- En *Ajustes → Tus datos* de Economía, Salud y Uni, junto al botón *Importar*.

Hay dos formatos:

| Botón | Archivo | Para qué |
|---|---|---|
| **Copia** | `vitalia-<módulo>-AAAA-MM-DD.json` o `vitalia-todo-AAAA-MM-DD.json` | Copia completa. Se puede **volver a importar** en *Ajustes → Tus datos* (Economía, Salud y Uni). |
| **Excel** | `vitalia-<módulo>-AAAA-MM-DD.xlsx` o `vitalia-todo-AAAA-MM-DD.xlsx` | Para mirarlos: una hoja por tabla, con nombres en vez de ids. Se abre en Excel, Numbers, Google Sheets, LibreOffice o la vista previa del iPhone. No se importa. |

## Privacidad y coste

- Los archivos se generan **en el navegador** (`src/core/download.ts`), con lo que la app ya puede leer: solo las filas del usuario que ha entrado (RLS en Supabase). No pasan por ningún servidor ni servicio de terceros.
- Sin dependencias nuevas: el `.xlsx` es un ZIP sin comprimir con XML que escribe la propia app.
- En **móvil** se abre el menú de compartir del sistema (en iPhone: *Guardar en Archivos*, AirDrop, Drive…), que también funciona con la app añadida a la pantalla de inicio. Si el sistema pide otro toque (pasa si preparar el archivo tardó), aparece el botón *Guardar <archivo>*. En **ordenador** se descarga directamente.
- Los archivos contienen datos personales: no se suben al repositorio.

## Formato de la copia (.json)

Versionado con `version` (hoy **1**; `BACKUP_VERSION` en `download.ts`). Si cambia de forma incompatible, se sube la versión y la importación sigue aceptando las anteriores.

Copia de un módulo:

```json
{
  "app": "econom",
  "module": "economy",
  "version": 1,
  "exported_at": "2026-11-26T10:00:00.000Z",
  "...": "una lista por tabla del módulo"
}
```

| `module` | Listas | Importación |
|---|---|---|
| `economy` | `settings`, `economies`, `categories`, `recurring`, `transactions`, `entities`, `positions`, `snapshots` | Sí (`economy/importExport.ts`) |
| `health` | `settings`, `exercises`, `sessions`, `sets`, `weights`, `daily` (sin la clave de Google Sheets) | Sí, sin duplicar |
| `uni` | `settings`, `subjects`, `classes`, `tasks`, `grade_parts`, `plan` | Sí, sin duplicar |
| `events` | `events`, `payments`, `musicians`, `event_musicians`, `expenses`, `recurring`, `documents` (justificantes y peticiones de señal), `profile` (datos para los documentos, con logo y firma), `tags`, `event_tags`, `songs`, `event_songs`, `song_folders` | Aún no (la copia guarda todo para poder añadirla) |

En el Excel, el logo y la firma no se incluyen (solo si existen) y los datos completos de cada justificante van en la columna *Todos los datos*.

Las filas van tal y como están en la base de datos, sin `user_id`; los `id` solo sirven para enlazar filas dentro del archivo (al importar se crean filas nuevas).

Copia de **todo** (`vitalia-todo-…json`):

```json
{
  "app": "econom",
  "module": "all",
  "version": 1,
  "exported_at": "…",
  "modules": { "uni": { "module": "uni", "...": "…" }, "economy": { "…": "…" }, "health": { "…": "…" }, "events": { "…": "…" } }
}
```

Cada módulo puede importar también este archivo: coge su parte de `modules` (`pickModule` en `download.ts`). Un módulo no acepta la copia de otro (comprueba `module`).

Si un módulo no se puede leer al descargar todo (por ejemplo, su SQL aún no está aplicado), la descarga sigue con los demás y avisa de cuál faltó.

## Añadir la descarga a un módulo nuevo

1. Crea `src/modules/<id>/backup.ts` con un `ModuleBackup` (`src/core/download.ts`):
   - `file`: nombre corto para el archivo.
   - `load()`: lee todas las tablas con el `db` del módulo (exporta `loadAll` de `store.tsx`) y devuelve `{ ...header('<id>'), ...datos }`.
   - `sheets(datos)`: hojas legibles (`name`, `columns`, `rows`): fechas `AAAA-MM-DD`, importes como número, sí/no como `true`/`false`, nombres en vez de ids.
2. Añade `backup: <id>Backup` al `AppModule` en `index.tsx`. Con eso aparece en el avatar y en *Descargar todo*.
3. Si el módulo importa, usa `parse…(pickModule(raw, '<id>'))` y comprueba `module`.
4. Si añades tablas o columnas al módulo, inclúyelas en `load()` y, si sirven para leer, en `sheets()`.
5. Pruebas en `src/core/download.test.ts`.
