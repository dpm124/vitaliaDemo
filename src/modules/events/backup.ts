import { header, type ModuleBackup } from '../../core/download'
import { eventMoney, paidByEvent } from './calc'
import { MOMENT_LABEL } from './tags'
import { loadAll, type Data } from './store'

/**
 * Descarga de los datos de Eventos: copia completa y hoja de cálculo.
 * Eventos aún no tiene importación; la copia guarda todas las tablas evt_* tal cual para poder añadirla.
 */
export const eventsBackup: ModuleBackup = {
  file: 'eventos',
  load: async () => ({ ...header('events'), ...(await loadAll()) }),
  sheets(raw) {
    const d = raw as unknown as Data
    const ev = new Map(d.events.map((e) => [e.id, e.name]))
    const mus = new Map(d.musicians.map((m) => [m.id, m.name]))
    const paid = paidByEvent(d.payments)
    const date = (s: string | null) => s ?? ''
    const tag = new Map(d.tags.map((t) => [t.id, t.name]))
    const song = new Map(d.songs.map((x) => [x.id, x]))
    const folder = new Map(d.song_folders.map((f) => [f.id, f.name]))
    const evDate = new Map(d.events.map((e) => [e.id, e.event_date]))
    return [
      {
        name: 'Eventos',
        columns: ['Fecha', 'Evento', 'Lugar', 'Teléfono', 'Total (€)', 'Cobrado (€)', 'Pendiente (€)', 'Etiquetas', 'Requisitos', 'Nota'],
        rows: [...d.events]
          .sort((a, b) => date(b.event_date).localeCompare(date(a.event_date)))
          .map((e) => {
            const m = eventMoney(e, paid.get(e.id) ?? 0)
            const tags = d.event_tags.filter((l) => l.event_id === e.id).map((l) => tag.get(l.tag_id)).filter(Boolean).join(', ')
            return [e.event_date, e.name, e.place, e.phone, Number(e.total), m.paid, m.pending, tags, e.requirements, e.note]
          }),
      },
      {
        name: 'Pagos',
        columns: ['Fecha', 'Evento', 'Concepto', 'Importe (€)', 'Cobrado'],
        rows: [...d.payments].sort((a, b) => date(b.date).localeCompare(date(a.date))).map((p) => [p.date, ev.get(p.event_id), p.label, Number(p.amount), p.received]),
      },
      {
        name: 'Músicos por evento',
        columns: ['Evento', 'Músico', 'Caché (€)', 'Pagado'],
        rows: d.event_musicians.map((l) => [ev.get(l.event_id), mus.get(l.musician_id), Number(l.fee), l.paid_out]),
      },
      { name: 'Músicos', columns: ['Nombre', 'Instrumentos', 'De dónde', 'Teléfono', 'Nota'], rows: d.musicians.map((m) => [m.name, m.instruments, m.origin, m.phone, m.note]) },
      {
        name: 'Gastos',
        columns: ['Fecha', 'Evento', 'Concepto', 'Importe (€)'],
        rows: [...d.expenses].sort((a, b) => b.date.localeCompare(a.date)).map((x) => [x.date, x.event_id ? ev.get(x.event_id) : 'General', x.concept, Number(x.amount)]),
      },
      { name: 'Etiquetas', columns: ['Etiqueta', 'Eventos'], rows: d.tags.map((t) => [t.name, d.event_tags.filter((l) => l.tag_id === t.id).length]) },
      {
        name: 'Repertorio',
        columns: ['Canción', 'Autor', 'Carpeta', 'Momento habitual', 'Nota'],
        rows: d.songs.map((x) => [x.title, x.author, x.folder_id ? folder.get(x.folder_id) : '', x.moment ? MOMENT_LABEL[x.moment] : '', x.note]),
      },
      { name: 'Carpetas de canciones', columns: ['Carpeta', 'Canciones'], rows: d.song_folders.map((f) => [f.name, d.songs.filter((x) => x.folder_id === f.id).length]) },
      {
        name: 'Canciones por evento',
        columns: ['Fecha', 'Evento', 'Momento', 'Orden', 'Canción', 'Autor'],
        rows: [...d.event_songs]
          .sort((a, b) => date(evDate.get(b.event_id) ?? null).localeCompare(date(evDate.get(a.event_id) ?? null)) || a.event_id.localeCompare(b.event_id) || a.moment.localeCompare(b.moment) || a.position - b.position)
          .map((l) => [evDate.get(l.event_id), ev.get(l.event_id), MOMENT_LABEL[l.moment] ?? l.moment, l.position, song.get(l.song_id)?.title, song.get(l.song_id)?.author]),
      },
      {
        name: 'Justificantes',
        columns: ['Número', 'Tipo', 'Título', 'Evento', 'Cliente', 'Importe (€)', 'Pendiente (€)', 'Fecha de pago', 'Actualizado', 'Todos los datos'],
        rows: d.documents.map((x) => [
          x.number,
          x.kind === 'deposit' ? 'Petición de señal' : 'Justificante de pago',
          x.title,
          x.event_id ? ev.get(x.event_id) : '',
          x.data?.client,
          Number(x.data?.amount ?? 0),
          Number(x.data?.pending ?? 0),
          x.data?.payDate,
          x.updated_at?.slice(0, 10),
          JSON.stringify(x.data ?? {}),
        ]),
      },
      // el logo y la firma solo van en la copia .json
      ...(d.profile
        ? [{ name: 'Datos para documentos', columns: ['Nombre', 'DNI/NIE', 'Ciudad', 'Cómo pagar', 'Con logo', 'Con firma'], rows: [[d.profile.issuer_name, d.profile.issuer_id, d.profile.city, d.profile.pay_info, !!d.profile.logo, !!d.profile.signature]] }]
        : []),
      {
        name: 'Gastos fijos',
        columns: ['Concepto', 'Importe al mes (€)', 'Desde', 'Meses', 'Día'],
        rows: d.recurring.map((r) => [r.concept, Number(r.amount), r.start_month, r.months, r.day]),
      },
    ]
  },
}
