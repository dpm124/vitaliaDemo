/**
 * Módulo Eventos: el negocio de eventos (bodas, novios, clientes). Tablas evt_* (ver supabase/events.sql).
 * Va aparte de Economía: este dinero no se mezcla con el de las libretas personales.
 */

/** Un evento o cliente con el total acordado */
export interface EventItem {
  id: string
  name: string
  /** día del evento (YYYY-MM-DD); null si aún no está fijado */
  event_date: string | null
  /** lo que te tiene que pagar en total, en euros */
  total: number
  /** dónde es (finca, iglesia, ciudad…) */
  place: string
  /** teléfono de contacto de los clientes */
  phone: string
  /** otros requisitos: canciones, horarios, vestuario… */
  requirements: string
  note: string
  /** movimiento de Economía con tu parte (si ya la pasaste) y el importe que se pasó */
  econ_tx_id: string | null
  econ_amount: number | null
}

/** Un cobro ya recibido de un evento (señal, resto…) */
export interface Payment {
  id: string
  event_id: string
  amount: number
  /** cuándo te lo pagaron; null si no lo apuntaste */
  date: string | null
  label: string
  /** false = pago previsto que aún no te han hecho */
  received: boolean
}

/** Un músico con el que trabajas */
export interface Musician {
  id: string
  name: string
  /** instrumentos, separados por comas ("Violín, Viola") */
  instruments: string
  /** de dónde viene (ciudad o pueblo) */
  origin: string
  phone: string
  /** otros datos (repertorio, disponibilidad, tarifa habitual…) */
  note: string
  /** avatar elegido ("2-1-3-0-1-4-2", ver avatar.ts); vacío = el que sale de su nombre */
  avatar: string
}

/** Un músico que va a un evento */
export interface EventMusician {
  id: string
  event_id: string
  musician_id: string
  /** lo que le pagas por el evento */
  fee: number
  /** si ya se lo has pagado */
  paid_out: boolean
}

/** Gasto del negocio: de un evento o general (event_id null, p. ej. bodas.net) */
export interface Expense {
  id: string
  event_id: string | null
  date: string
  concept: string
  amount: number
  /** movimiento de Economía (solo gastos generales) */
  econ_tx_id: string | null
  /** si es el pago de un mes de un gasto fijo */
  recurring_id: string | null
}

/** Gasto fijo que se repite cada mes (p. ej. la suscripción a bodas.net) */
export interface Recurring {
  id: string
  concept: string
  /** importe de cada mes */
  amount: number
  /** primer mes, YYYY-MM */
  start_month: string
  /** cuántos meses dura (12 = un año) */
  months: number
  /** día del mes en que se paga */
  day: number
}

export type DocKind = 'receipt' | 'deposit'

/** Todo lo que sale en un documento. Son textos libres para poder escribir cosas como «pendiente de confirmar». */
export interface DocData {
  /** Nombre de quien paga (los novios o el cliente) */
  client: string
  /** DNI/NIE de quien paga; vacío = se deja una línea para rellenar a mano */
  clientId: string
  /** Tratamiento: «D.», «D.ª» o «D./D.ª» */
  treatment: string
  eventType: string
  eventDate: string
  time: string
  duration: string
  place: string
  pack: string
  /** Otras condiciones, una por línea */
  extra: string
  total: number
  /** Justificante: lo que se ha recibido. Petición: la señal que se pide */
  amount: number
  /** Lo que falta después de este pago (justificante) o de la señal (petición) */
  pending: number
  method: string
  /** Fecha del cobro (justificante) o fecha límite para pagar la señal (petición), YYYY-MM-DD */
  payDate: string
  concept: string
  /** Petición de señal: cómo pagarla (Bizum, cuenta…) */
  payInfo: string
  city: string
  /** Fecha del documento, YYYY-MM-DD */
  issuedOn: string
}

export interface DocItem {
  id: string
  event_id: string | null
  kind: DocKind
  /** Número correlativo por año, p. ej. «2026-007» */
  number: string
  title: string
  data: DocData
  updated_at: string
}

/** Datos fijos de quien firma los documentos (uno por usuario) */
export interface Profile {
  id: string
  issuer_name: string
  issuer_id: string
  city: string
  pay_info: string
  /** imagen en data URL (o vacío) */
  logo: string
  signature: string
}

/** Etiqueta para distinguir eventos (Boda, Ceremonia civil…) con un color de TAG_COLORS (tags.ts) */
export interface Tag {
  id: string
  name: string
  color: string
}

export interface EventTag {
  id: string
  event_id: string
  tag_id: string
}

/** Momento de un evento en el que suena una canción */
export type Moment = 'entrada' | 'ceremonia' | 'salida' | 'coctel' | 'banquete' | 'baile' | 'otro'

/** Una canción de tu repertorio */
export interface Song {
  id: string
  title: string
  author: string
  /** momento en el que la sueles tocar; vacío = cualquiera */
  moment: Moment | ''
  note: string
  /** carpeta en la que la guardas (opcional) */
  folder_id?: string | null
}

/** Carpeta para organizar las canciones */
export interface SongFolder {
  id: string
  name: string
  color: string
}

/** Una canción en un momento de un evento, en el orden de position */
export interface EventSong {
  id: string
  event_id: string
  song_id: string
  moment: Moment
  position: number
}

export type Tables = {
  events: EventItem
  payments: Payment
  musicians: Musician
  event_musicians: EventMusician
  expenses: Expense
  recurring: Recurring
  documents: DocItem
  profile: Profile
  tags: Tag
  event_tags: EventTag
  songs: Song
  event_songs: EventSong
  song_folders: SongFolder
}
export type TableName = keyof Tables
