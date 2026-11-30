import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle, Check, ChevronLeft, ClipboardList, FileCheck2, FileClock, FileText, ListMusic, MapPin, Music, Pencil, Phone, Plus, Receipt, Tags as TagsIcon, X } from 'lucide-react'
import { money, today as todayIso } from '../../../core/format'
import { Empty, Sheet } from '../../../core/ui'
import { available, checkEvent, dateLabel, eventMoney, eventSplit, fixedLeft, status, whenLabel } from '../calc'
import { useStore } from '../store'
import type { Expense, Moment, Payment } from '../types'
import { ErrorBanner, PaidBar, StatusPill } from '../components/bits'
import { EventForm } from '../components/EventForm'
import { PaymentForm } from '../components/PaymentForm'
import { MusicianPicker } from '../components/MusicianPicker'
import { ExpenseForm } from '../components/ExpenseForm'
import { FeeInput } from '../components/FeeInput'
import { Avatar } from '../components/Avatar'
import { SendToEconomy } from '../components/SendToEconomy'
import { db } from '../db'
import { useCreateDoc } from '../useCreateDoc'
import { KIND_LABEL, shortDate } from '../docs'
import { TagChip, TagPicker } from '../components/Tags'
import { SongPicker, Setlist } from '../components/Repertoire'
import { tagDiff, tagsByEvent } from '../tags'

/** Ficha de un evento: total, cobros (señal, resto…) y lo que falta */
export function EventDetailPage() {
  const { id } = useParams()
  const { data, error, clearError, run } = useStore()
  const nav = useNavigate()
  const [editing, setEditing] = useState(false)
  const [pay, setPay] = useState<Payment | 'new' | null>(null)
  const [picking, setPicking] = useState(false)
  const [expense, setExpense] = useState<Expense | 'new' | null>(null)
  const [sending, setSending] = useState(false)
  const [songs, setSongs] = useState<Moment | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [tagging, setTagging] = useState(false)
  const today = todayIso()
  const createDoc = useCreateDoc()

  const e = data.events.find((x) => x.id === id)
  if (!e)
    return (
      <div className="space-y-4">
        <Link to="/eventos/lista" className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 dark:text-indigo-400">
          <ChevronLeft size={16} /> Eventos
        </Link>
        <Empty>Este evento ya no existe.</Empty>
      </div>
    )

  const payments = data.payments.filter((p) => p.event_id === e.id).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
  const links = data.event_musicians.filter((x) => x.event_id === e.id)
  const byMusician = new Map(data.musicians.map((x) => [x.id, x]))
  const crew = links.map((l) => ({ link: l, musician: byMusician.get(l.musician_id) })).filter((x) => x.musician).sort((a, b) => a.musician!.name.localeCompare(b.musician!.name))
  const costs = data.expenses.filter((x) => x.event_id === e.id).sort((a, b) => a.date.localeCompare(b.date))
  const unpaidCrew = crew.filter((x) => !x.link.paid_out).map((x) => x.link)
  const split = eventSplit(e, data.event_musicians, data.expenses)
  const free = available(data.events, data.payments, data.event_musicians, data.expenses, data.recurring).free
  // lo que puedes pasar sin dejar de cubrir músicos y gastos fijos (si ya lo pasaste, ese dinero vuelve a contar)
  const keep = { mine: split.mine, safe: Math.min(split.mine, Math.round((free + (e.econ_tx_id ? Number(e.econ_amount ?? 0) : 0)) * 100) / 100), fixed: fixedLeft(data.recurring, data.expenses) }
  const issues = checkEvent(e, data.payments, data.event_musicians, data.expenses)
  const received = payments.filter((p) => p.received)
  const docs = data.documents.filter((d) => d.event_id === e.id)
  const planned = payments.filter((p) => !p.received)
  const tags = tagsByEvent(data.tags, data.event_tags).get(e.id) ?? []
  const songCount = data.event_songs.filter((l) => l.event_id === e.id).length
  const withSongs = data.events.filter((x) => x.id !== e.id && data.event_songs.some((l) => l.event_id === x.id))
  const copySongs = (from: string) =>
    run(() =>
      db.insert(
        'event_songs',
        data.event_songs.filter((l) => l.event_id === from).map((l) => ({ event_id: e.id, song_id: l.song_id, moment: l.moment, position: l.position })),
      ),
    )
  /** Es un extra: el total sube hasta lo pagado y queda apuntado en la nota */
  const acceptExtra = (newTotal: number, extra: number) =>
    run(() =>
      db.update('events', e.id, {
        total: Math.round(newTotal * 100) / 100,
        note: `${e.note ? `${e.note}\n` : ''}Extra de ${money(extra)} (${dateLabel(todayIso())})`.slice(0, 500),
      }),
    )
  const m = eventMoney(
    e,
    payments.filter((p) => p.received).reduce((s, p) => s + p.amount, 0),
  )

  return (
    <div className="space-y-4">
      <Link to="/eventos/lista" className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 dark:text-indigo-400">
        <ChevronLeft size={16} /> Eventos
      </Link>
      <ErrorBanner error={error} onClose={clearError} />

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{e.name}</h1>
          <p className="text-sm muted">
            {dateLabel(e.event_date)}
            {e.event_date && ` · ${whenLabel(today, e.event_date)}`}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {tags.map((t) => (
              <TagChip key={t.id} tag={t} />
            ))}
            <button className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-xs font-medium muted dark:border-slate-600" onClick={() => setTagging(true)}>
              {tags.length ? <Pencil size={12} /> : <TagsIcon size={14} />} {tags.length ? 'Cambiar' : 'Añadir etiqueta'}
            </button>
          </div>
        </div>
        <button className="btn-ghost shrink-0 px-3" onClick={() => setEditing(true)} aria-label="Editar evento">
          <Pencil size={18} />
        </button>
      </div>

      {issues.map((i) => (
        <section key={i.kind} className="rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:ring-amber-900" role="alert">
          <div className="flex gap-2.5">
            <AlertTriangle size={20} className="mt-0.5 shrink-0 text-amber-600" />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-sm font-medium">Las cuentas no cuadran. {i.text}</p>
              {i.kind === 'oversplit' ? (
                <div className="flex flex-wrap gap-2">
                  <button className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setEditing(true)}>
                    Corregir el total
                  </button>
                  <span className="self-center text-xs muted">o cambia abajo lo que pagas a los músicos o los gastos.</span>
                </div>
              ) : (
                <>
                  <p className="text-xs muted">¿Es un extra (te pagan más de lo acordado) o un error al apuntarlo?</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="btn-primary px-3 py-1.5 text-sm"
                      onClick={() => acceptExtra(Number(e.total) + i.amount, i.amount)}
                    >
                      Es un extra: subir el total a {money(Number(e.total) + i.amount)}
                    </button>
                    <button
                      className="btn-ghost px-3 py-1.5 text-sm"
                      onClick={() => {
                        const list = i.kind === 'overpaid' ? received : planned
                        setPay(list[list.length - 1] ?? null)
                      }}
                    >
                      Es un error: corregir el cobro
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      ))}

      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium muted">Total acordado</span>
          <StatusPill s={status(e, m, today)} />
        </div>
        <div className="font-display text-3xl font-bold tabular-nums">{money(Number(e.total))}</div>
        <PaidBar m={m} className="h-3" />
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <div className="muted">Ya pagado</div>
            <div className="text-lg font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">{money(m.paid)}</div>
          </div>
          <div>
            <div className="muted">Le falta</div>
            <div className="text-lg font-semibold tabular-nums">{money(m.pending)}</div>
          </div>
        </div>
      </section>

      {(e.place || e.phone || e.requirements || e.note) && (
        <section className="card space-y-2.5 text-sm">
          {e.place && (
            <div className="flex gap-2.5">
              <MapPin size={18} className="mt-0.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <span>{e.place}</span>
            </div>
          )}
          {e.phone && (
            <div className="flex gap-2.5">
              <Phone size={18} className="mt-0.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <a className="font-medium text-indigo-700 underline-offset-2 hover:underline dark:text-indigo-300" href={`tel:${e.phone.replace(/[^\d+]/g, '')}`}>
                {e.phone}
              </a>
            </div>
          )}
          {e.requirements && (
            <div className="flex gap-2.5">
              <ClipboardList size={18} className="mt-0.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <div>
                <div className="text-xs font-medium muted">Otros requisitos</div>
                <p className="whitespace-pre-line">{e.requirements}</p>
              </div>
            </div>
          )}
          {e.note && <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">{e.note}</p>}
        </section>
      )}

      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-semibold">
            <Music size={18} /> Músicos y reparto
          </h2>
          <button className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setPicking(true)}>
            {crew.length ? 'Cambiar' : 'Elegir'}
          </button>
        </div>
        {!crew.length && (
          <button className="btn-primary w-full" onClick={() => setPicking(true)}>
            <Plus size={18} /> Elegir músicos y su cachet
          </button>
        )}
        {crew.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {crew.map(({ link: l, musician: x }) => (
              <div key={l.id} className="flex items-center gap-2 py-2">
                <button
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${l.paid_out ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 dark:border-slate-600'}`}
                  aria-label={l.paid_out ? `Marcar que aún no le has pagado a ${x!.name}` : `Marcar que ya le has pagado a ${x!.name}`}
                  aria-pressed={l.paid_out}
                  title={l.paid_out ? 'Ya le has pagado' : 'Aún no le has pagado'}
                  onClick={() => run(() => db.update('event_musicians', l.id, { paid_out: !l.paid_out }))}
                >
                  {l.paid_out && <Check size={14} strokeWidth={3} />}
                </button>
                <Avatar code={x!.avatar} name={x!.name} instruments={x!.instruments} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{x!.name}</div>
                  <div className="truncate text-xs muted">{x!.instruments || '—'}{l.paid_out ? ' · pagado' : ''}</div>
                </div>
                {removing === l.id ? (
                  <button className="shrink-0 rounded-xl bg-rose-600 px-3 py-1.5 text-sm font-medium text-white" onClick={() => run(() => db.remove('event_musicians', l.id)).then(() => setRemoving(null))} onBlur={() => setRemoving(null)} autoFocus>
                    Quitar
                  </button>
                ) : (
                  <>
                    <FeeInput link={l} />
                    <button className="shrink-0 rounded-lg p-1.5 muted hover:text-rose-600" aria-label={`Quitar a ${x!.name} de este evento`} onClick={() => setRemoving(l.id)}>
                      <X size={16} />
                    </button>
                  </>
                )}
              </div>
            ))}
            {unpaidCrew.length > 1 && (
              <button className="w-full pt-2 text-left text-sm font-medium text-indigo-600 dark:text-indigo-400" onClick={() => run(async () => { for (const l of unpaidCrew) await db.update('event_musicians', l.id, { paid_out: true }) })}>
                ✓ Ya les he pagado a todos
              </button>
            )}
          </div>
        )}

        <div>
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Receipt size={16} /> Gastos del evento
            </h3>
            <button className="text-sm font-medium text-indigo-600 dark:text-indigo-400" onClick={() => setExpense('new')}>
              + Añadir gasto
            </button>
          </div>
          {costs.map((x) => (
            <button key={x.id} className="flex w-full items-center gap-3 py-1.5 text-left text-sm" onClick={() => setExpense(x)}>
              <span className="min-w-0 flex-1 truncate">{x.concept}</span>
              <span className="text-xs muted">{dateLabel(x.date)}</span>
              <span className="tabular-nums">{money(x.amount)}</span>
            </button>
          ))}
        </div>

        <div className="space-y-1 rounded-2xl bg-pink-50 p-3 text-sm dark:bg-pink-950/30">
          <div className="flex justify-between">
            <span className="muted">Total del evento</span>
            <span className="tabular-nums">{money(split.total)}</span>
          </div>
          <div className="flex justify-between">
            <span className="muted">Para músicos</span>
            <span className="tabular-nums">−{money(split.musicians)}</span>
          </div>
          <div className="flex justify-between">
            <span className="muted">Gastos</span>
            <span className="tabular-nums">−{money(split.expenses)}</span>
          </div>
          <div className="flex justify-between border-t border-pink-200 pt-1 font-semibold dark:border-pink-900">
            <span>Para ti</span>
            <span className={`tabular-nums ${split.mine < 0 ? 'text-rose-600' : 'text-indigo-700 dark:text-indigo-300'}`}>{money(split.mine)}</span>
          </div>
        </div>
        {e.econ_tx_id ? (
          <button className="w-full text-center text-sm font-medium text-emerald-700 dark:text-emerald-400" onClick={() => setSending(true)}>
            ✓ Pasado {money(e.econ_amount ?? 0)} a Economía
            {split.mine - Number(e.econ_amount ?? 0) > 0.005 && <span className="block text-xs font-normal muted">{money(split.mine - Number(e.econ_amount ?? 0))} se quedan en el negocio · Cambiar</span>}
          </button>
        ) : (
          <>
            <button className="btn-ghost w-full" onClick={() => setSending(true)} disabled={split.mine <= 0}>
              Pasar mi parte a Economía
            </button>
            {split.mine > 0 && keep.fixed.length > 0 && keep.safe < split.mine && (
              <p className="text-center text-xs muted">Te quedan gastos fijos por pagar: podrás dejar parte en el negocio para cubrirlos.</p>
            )}
          </>
        )}
      </section>

      <section className="card">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="font-semibold">Cobros</h2>
          <button className={`${m.pending > 0 && received.length ? 'btn-ghost' : 'btn-primary'} px-3 py-1.5 text-sm`} onClick={() => setPay('new')}>
            <Plus size={16} /> Apuntar cobro
          </button>
        </div>
        {m.pending > 0 && received.length > 0 && !planned.length && (
          <button
            className="btn-primary my-2 w-full"
            onClick={() => run(() => db.insert('payments', [{ event_id: e.id, amount: Math.round(m.pending * 100) / 100, date: today, label: 'Resto', received: true }]))}
          >
            <Check size={18} /> Me ha pagado el resto ({money(m.pending)}) hoy
          </button>
        )}
        {!payments.length && <p className="py-2 text-sm muted">Aún no te ha pagado nada. Puedes apuntar también pagos previstos, con la fecha en que los esperas.</p>}
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {payments.map((p) => (
            <div key={p.id} className="flex items-center gap-2">
              <button className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left" onClick={() => setPay(p)}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 font-medium">
                    {p.label || 'Pago'}
                    {!p.received && <span className="chip bg-amber-100 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">Previsto</span>}
                  </div>
                  <div className="text-xs muted">{p.date ? dateLabel(p.date) : 'Sin fecha'}</div>
                </div>
                <div className={`font-semibold tabular-nums ${p.received ? '' : 'muted'}`}>{money(p.amount)}</div>
              </button>
              {!p.received && (
                <button className="btn-primary shrink-0 px-3 py-1.5 text-sm" onClick={() => run(() => db.update('payments', p.id, { received: true, date: today }))}>
                  <Check size={16} /> Cobrado
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-semibold">
            <ListMusic size={18} /> Repertorio
            {songCount > 0 && <span className="text-sm font-normal muted">· {songCount} {songCount === 1 ? 'canción' : 'canciones'}</span>}
          </h2>
          {songCount > 0 && (
            <button className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 dark:text-indigo-400" onClick={() => setSongs('entrada')}>
              <Plus size={16} /> Añadir
            </button>
          )}
        </div>
        {songCount === 0 && (
          <div className="space-y-2">
            <button className="btn-primary w-full" onClick={() => setSongs('entrada')}>
              <Plus size={18} /> Elegir canciones
            </button>
            {withSongs.length > 0 && (
              <select className="input text-sm" value="" aria-label="Copiar el repertorio de otro evento" onChange={(ev) => ev.target.value && copySongs(ev.target.value)}>
                <option value="">Copiar el repertorio de otro evento…</option>
                {withSongs.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        <Setlist eventId={e.id} onAdd={setSongs} />
      </section>

      <section className="card space-y-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <FileText size={18} /> Documentos para el cliente
        </h2>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-ghost px-2 text-sm" onClick={() => createDoc('deposit', e.id)}>
            <FileClock size={16} /> Pedir señal
          </button>
          <button className="btn-ghost px-2 text-sm" onClick={() => createDoc('receipt', e.id)}>
            <FileCheck2 size={16} /> Justificante
          </button>
        </div>
        {docs.map((d) => (
          <Link key={d.id} to={`/eventos/documento/${d.id}`} className="flex items-center gap-3 py-1.5 text-sm">
            <span className="min-w-0 flex-1 truncate font-medium">{KIND_LABEL[d.kind]}</span>
            <span className="text-xs muted">
              Nº {d.number} · {shortDate(d.data.issuedOn)}
            </span>
          </Link>
        ))}
      </section>

      <Sheet open={songs !== null} onClose={() => setSongs(null)} title="Canciones del evento">
        {songs !== null && <SongPicker eventId={e.id} initial={songs} />}
      </Sheet>
      <Sheet open={picking} onClose={() => setPicking(false)} title="Músicos del evento">
        {picking && <MusicianPicker eventId={e.id} />}
      </Sheet>
      <Sheet open={expense !== null} onClose={() => setExpense(null)} title={expense === 'new' ? 'Nuevo gasto' : 'Gasto'}>
        {expense !== null && <ExpenseForm key={expense === 'new' ? 'new' : expense.id} expense={expense === 'new' ? undefined : expense} eventId={e.id} onDone={() => setExpense(null)} />}
      </Sheet>
      <Sheet open={sending} onClose={() => setSending(false)} title="Pasar a Economía">
        {sending && (
          <SendToEconomy
            kind="income"
            amount={e.econ_tx_id ? Number(e.econ_amount ?? split.mine) : Math.max(0, keep.safe)}
            keep={keep}
            description={`Eventos · ${e.name}`}
            date={e.event_date}
            txId={e.econ_tx_id}
            onSent={(tx, amount) => run(() => db.update('events', e.id, { econ_tx_id: tx, econ_amount: amount })).then(() => setSending(false))}
          />
        )}
      </Sheet>
      <Sheet open={tagging} onClose={() => setTagging(false)} title="Etiquetas del evento">
        {tagging && (
          <div className="space-y-3">
            <p className="text-sm muted">Toca para poner o quitar. Se guarda al momento.</p>
            <TagPicker
              selected={tags.map((t) => t.id)}
              onChange={(ids) =>
                run(async () => {
                  const diff = tagDiff(data.event_tags.filter((l) => l.event_id === e.id), ids)
                  for (const r of diff.remove) await db.remove('event_tags', r)
                  if (diff.add.length) await db.insert('event_tags', diff.add.map((tag_id) => ({ event_id: e.id, tag_id })))
                })
              }
            />
            <button className="btn-primary w-full" onClick={() => setTagging(false)}>
              Listo
            </button>
          </div>
        )}
      </Sheet>
      <Sheet open={editing} onClose={() => setEditing(false)} title="Editar evento">
        {editing && <EventForm event={e} onDone={() => setEditing(false)} onDeleted={() => nav('/eventos/lista', { replace: true })} />}
      </Sheet>
      <Sheet open={pay !== null} onClose={() => setPay(null)} title={pay === 'new' ? 'Apuntar cobro' : 'Cobro'}>
        {pay !== null && <PaymentForm key={pay === 'new' ? 'new' : pay.id} eventId={e.id} pending={m.pending} hasPayments={payments.length > 0} payment={pay === 'new' ? undefined : pay} onDone={() => setPay(null)} />}
      </Sheet>
    </div>
  )
}
