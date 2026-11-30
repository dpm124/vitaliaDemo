# Módulos

Cada módulo es una "mini app" con su ruta, su carpeta en `src/modules/` y su SQL en `supabase/`. El menú de inicio (`/`) muestra un botón por módulo; el logo de cada módulo, arriba a la izquierda, vuelve al menú.

## Universidad (`/uni`, `src/modules/uni`, `supabase/uni.sql`, tablas `uni_*`)

| Pestaña | Ruta | Qué hace |
|---|---|---|
| Hoy | `/uni` | Lo urgente primero: entregas y exámenes pendientes, clases y plan de estudio de hoy |
| Calendario | `/uni/calendario` | Entregas (`entrega`) y exámenes (`examen`) por fecha |
| Horario | `/uni/horario` | Clases semanales (teoría o laboratorio, aula, hora) |
| Notas | `/uni/notas` | Partes de la nota con su peso; calcula la nota final y lo que falta para aprobar (nota de aprobado en ajustes) |
| Ajustes | `/uni/ajustes` | Asignaturas (nombre, color), nota de aprobado, exportar / importar |

- La app es la **fuente de verdad**: no se sincroniza con el Google Sheet antiguo.
- El horario de gimnasio no va aquí (es de Salud).

## Economía (`/economia`, `src/modules/economy`, `supabase/economy.sql`, tablas `econ_*`)

| Pestaña | Ruta | Qué hace |
|---|---|---|
| Inicio | `/economia` | Resumen del mes de la libreta elegida: ingresos, gastos (fijos y variables), ahorro e inversión objetivo |
| Movimientos | `/economia/movimientos` | Lista y alta de ingresos y gastos; movimientos recurrentes (`econ_recurring`) que se generan cada mes |
| Patrimonio | `/economia/patrimonio` | Entidades (bancos, brókers) con varias posiciones (efectivo, cuenta, ahorro, inversión), separado en dinero seguro e inversión, con historial y gráficas |
| Ajustes | `/economia/ajustes` | Libretas, categorías (comunes a todas), ahorro e inversión como cantidad fija o %, exportar / importar |
| Liquidación | `/economia/liquidacion/:id` | Para una libreta que paga otra persona (p. ej. "Uni", pagada por los padres): cuánto te deben o debes cada mes, arrastrado al siguiente |

- Libretas (`econ_economies`): hoy Personal y Uni. Moneda: solo euros.
- Recibe ingresos desde Eventos ("Pasar mi parte a Economía", ver abajo) en la categoría **Eventos**, que se crea sola.

## Salud y gimnasio (`/salud`, `src/modules/health`, `supabase/health.sql`, tablas `health_*`)

| Pestaña | Ruta | Qué hace |
|---|---|---|
| Hoy | `/salud` | Apuntar series con un toque (propone lo del último día), repetir rutina, aviso de récord; peso corporal; checks diarios: pastilla de la mañana, insulina lenta de la noche, creatina y vasos de agua |
| Progreso | `/salud/progreso` | Tarjetas por ejercicio con minigráfica, detalle con gráfica y récords, peso corporal |
| Historial | `/salud/historial` | Calendario y lista de entrenos; editar o borrar cualquier dato |
| Ajustes | `/salud/ajustes` | Catálogo de ejercicios (modo `weight`, `assisted` o `reps`; en *asistida* menos peso es mejor), tamaño del vaso y objetivo de agua, clave de Google Sheets, exportar / importar |

- Copia automática a Google Sheets (solo lectura, cada hora): [salud-google-sheets.md](salud-google-sheets.md).
- Fuera de alcance por decisión de producto: pasos, hábitos, volumen total, tabla de series, duración del entreno.

## Eventos (`/eventos`, `src/modules/events`, `supabase/events.sql`, tablas `evt_*`)

Negocio de eventos (bodas, clientes). El dinero va **aparte de Economía**; solo pasa a Economía cuando el usuario lo envía.

| Pestaña | Ruta | Qué hace |
|---|---|---|
| Resumen | `/eventos` | Ya cobrado, pendiente y total esperado; lo que queda por cobrar de cada evento |
| Eventos | `/eventos/lista` y `/eventos/evento/:id` | Lista con barra de cobro o calendario del mes, filtro por etiqueta (Boda, Cóctel…) y aviso para crearlas si aún no hay; ficha con etiquetas que se ponen o quitan con un toque (botón «Añadir etiqueta» bajo el título), lugar, teléfono, requisitos, nota, pagos (señal, resto; cobrados o previstos), músicos con su caché y si ya se les pagó, gastos del evento, repertorio por momentos |
| Dinero | `/eventos/dinero` | Lo que entra cada mes (cobrado y previsto), lo que queda por pagar a músicos, gastos del negocio (de un evento o generales, p. ej. una suscripción) y botones para pasar a Economía |
| Músicos | `/eventos/musicos` | Músicos con instrumentos, procedencia y teléfono |
| Canciones | `/eventos/canciones` | Repertorio: canciones con autor, momento habitual y notas, para elegirlas en cada evento |
| Crecimiento | `/eventos/crecimiento` | Evolución del negocio por **fecha del evento** |

- "Pasar mi parte a Economía" (`economyBridge.ts`): crea un ingreso en la libreta elegida (Personal por defecto) con *total − músicos − gastos del evento*. Guarda `econ_tx_id` y `econ_amount` para no duplicarlo y actualizarlo si cambia. Los gastos generales pueden pasar como gasto; los gastos de un evento no (ya están descontados).
- Aviso cuando las cuentas de un evento no cuadran: cobrado de más (extra o error) o pagos previstos por encima del total (`calc.ts`).
- Empezó vacío: no hay importación desde un Sheet. Se puede descargar (copia y Excel) desde el avatar: [descargar-datos.md](descargar-datos.md).

## Añadir un módulo nuevo

1. Crea `src/modules/<id>/index.tsx` que exporte un `AppModule` (`src/core/modules.ts`): `id`, `name`, `fullName`, `icon`, `logo` (en `public/brand/<id>-96.webp` y `-192.webp`), `accent`, `base`, `nav`, `routes` y `Provider`.
2. Añádelo a `src/modules/registry.ts` (el orden de la lista es el del menú de inicio).
3. Si necesita datos: `supabase/<id>.sql` con tablas con prefijo propio, siguiendo [base-de-datos.md](base-de-datos.md#reglas-para-tablas-nuevas); añádelo a `supabase/tests/run.sh` y a `rls_test.sql`; y usa `createRepo('<prefijo>_')`.
4. Si el borrado de una fila debe borrar otras, en modo local hay que emularlo con `localCascade` (`src/core/repo.ts`).
5. Añade la descarga de sus datos (`backup.ts`): [descargar-datos.md](descargar-datos.md#añadir-la-descarga-a-un-módulo-nuevo).
6. Documenta el módulo en este archivo.
