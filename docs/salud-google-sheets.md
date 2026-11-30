# Copiar los datos de Salud a Google Sheets

La app es donde se apuntan los entrenos. Esta copia sirve para tenerlos también en tu Google Sheet
(por ejemplo, para que Gemini los lea). Se actualiza sola cada hora y **solo lee**: desde el Sheet
no se puede cambiar nada de Vitalia.

## Qué se copia

Dos pestañas nuevas en tu Sheet (no se tocan las que ya tienes):

| Pestaña | Una fila por… | Columnas |
|---|---|---|
| `SALUD_SERIES` | serie | FECHA, EJERCICIO, GRUPO, TIPO, SERIE, REPS, PESO (kg), NOTA, NOTA DEL ENTRENO |
| `SALUD_DIARIO` | día con peso, pastilla, insulina, creatina o agua | FECHA, PESO (kg), NOTA DEL PESO, CREATINA, PASTILLA (MAÑANA), INSULINA LENTA (NOCHE), VASOS DE AGUA, AGUA (L) |

En los ejercicios de tipo *Asistida* (p. ej. Dominadas) el peso es la ayuda de la máquina: menos es mejor.
Las pestañas se reescriben enteras en cada copia, así que no escribas en ellas.

## Activarlo (5 minutos, una sola vez)

1. En la app: **Salud → Ajustes → Google Sheets → Crear mi clave**. Copia la clave (solo se enseña una vez).
2. Pulsa **Copiar script**.
3. En tu Google Sheet: **Extensiones → Apps Script**. Borra lo que haya, pega el script y guarda (icono del disquete).
4. Vuelve al Sheet y recárgalo. Aparece el menú **Vitalia**:
   - **1. Poner mi clave**: pega la clave. Google te pedirá permiso la primera vez (el script necesita leer y escribir este Sheet y conectarse a Vitalia). Al terminar ya verás las dos pestañas.
   - **2. Copiar cada hora**: deja la copia automática.
5. En la app, en el mismo apartado, verás la hora de la última copia.

Si Google avisa de que la app "no está verificada", es porque el script es tuyo y no está publicado: entra en *Configuración avanzada → Ir a…*.

## Seguridad

- La clave tiene 256 bits aleatorios. Vitalia solo guarda su huella (SHA-256), nunca la clave.
- Con la clave solo se pueden **leer** tus datos de Salud (no los de Economía ni los de otros usuarios).
- El script guarda la clave en las *propiedades de usuario* de Apps Script: aunque compartas el Sheet, los demás no la ven.
- Si la pierdes o crees que alguien la tiene: **Cambiar clave** (la anterior deja de funcionar al momento) y vuelve a ponerla con el menú. **Desactivar** corta la copia.
- Lo que se copia al Sheet queda en tu cuenta de Google: compártelo solo con quien quieras que vea esos datos.

## Coste

Cero. Apps Script es gratis con una cuenta de Google y una copia por hora está muy por debajo de sus límites y de los de Supabase Free.
