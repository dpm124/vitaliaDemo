# Cambiar de proveedor

La app no depende de Supabase ni de Google. Todo lo que habla con el proveedor de cuentas y datos está en `src/core/backend/`:

```
src/core/backend/
  types.ts      el contrato: qué necesita la app (cuentas, verificación en dos pasos, datos)
  index.ts      elige qué adaptador se usa (el único sitio que hay que tocar al cambiar)
  supabase.ts   adaptador de Supabase (el único archivo que importa @supabase/supabase-js)
  local.ts      adaptador local: sin cuentas, datos en el navegador (modo local y demo)
```

Las pantallas, los módulos y los cálculos solo usan `backend.auth` y `createRepo(...)`, así que no cambian.

## Qué hay que hacer para cambiar

1. **Escribir el adaptador** `src/core/backend/<proveedor>.ts` que devuelva un objeto `Backend` (ver `types.ts`):
   - `auth`: entrar, registrarse, recuperar contraseña, cerrar sesión en todos los dispositivos, borrar la cuenta y la verificación en dos pasos (TOTP). Los errores del proveedor se traducen a los códigos de `BackendErrorCode`: así los mensajes al usuario son los mismos y nunca muestran detalles internos.
   - `repo(prefijo)`: listar, insertar (con *upsert* opcional), actualizar y borrar filas, y un documento de ajustes por usuario.
   - `cascades`: `true` si la base de datos borra en cascada por su cuenta. Si es `false`, la app lo emula.
2. **Elegirlo en `index.ts`**, con sus variables de entorno.
3. **Montar la seguridad en el servidor del proveedor**, no en la web. Tiene que cumplir lo mismo que hoy cumple `supabase/*.sql` (y que prueba `supabase/tests/rls_test.sql`):
   - cada usuario solo ve y modifica sus filas;
   - no se puede enlazar una fila con datos de otro usuario;
   - límites de tamaño e importe;
   - si el usuario tiene la verificación en dos pasos, sin el código no hay acceso a sus datos;
   - borrar la cuenta borra todos sus datos.
4. **Ajustar la CSP** de `public/_headers` (`connect-src`) al dominio del nuevo proveedor.
5. **Pasar los datos**: cada usuario exporta su copia en *Ajustes → Tus datos → Exportar* de cada módulo (Eventos aún no tiene exportar) y la importa en la app nueva (*Ajustes → Importar*). El formato JSON no depende del proveedor.

## Alternativas gratuitas

Antes de cambiar, comprueba en la web de cada uno que su plan gratuito sigue cubriendo lo que necesitas: estas condiciones cambian con el tiempo.

| Proveedor | Cuentas | Datos | Seguridad por usuario | Notas |
|---|---|---|---|---|
| Supabase (actual) | Sí, con Google y 2FA | PostgreSQL | Row Level Security (SQL) | Plan gratuito; el proyecto se pausa tras 1 semana sin uso y se reactiva desde el panel |
| Firebase | Sí, con Google | Firestore (documentos) | *Security Rules* | Plan Spark gratuito; la 2FA con app de autenticación necesita Identity Platform (revisa sus límites gratuitos antes) |
| Appwrite Cloud | Sí, con Google y 2FA | Base de datos propia | Permisos por documento | Plan gratuito |
| PocketBase | Sí, con Google | SQLite | Reglas por colección | Hay que alojarlo tú (por ejemplo en un servidor gratuito) |
| Backend propio (Spring Boot + PostgreSQL) | Lo programas tú | PostgreSQL | El SQL de `supabase/` sirve casi igual | Necesita un alojamiento para el servidor |

El esquema de `supabase/*.sql` es PostgreSQL estándar. Solo `auth.uid()`, `auth.jwt()` y `auth.users` son propios de Supabase, así que se puede llevar a cualquier PostgreSQL.

## Quitar "Entrar con Google" sin cambiar de proveedor

Pon `VITE_OAUTH_PROVIDERS=` (vacío) en las variables de build de tu hosting (hoy Cloudflare: *Settings → Build → Build variables and secrets*) y vuelve a desplegar: el botón desaparece y se sigue entrando con email y contraseña.
