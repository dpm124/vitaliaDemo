import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, Copy, Plus, X } from 'lucide-react'
import { db } from '../db'
import { useStore } from '../store'
import { MOMENT_LABEL, MOMENTS, moveSong, nextPosition, setlist } from '../tags'
import type { Moment, Song } from '../types'

/** Fila de chips para elegir un momento */
export function MomentChips({ value, onChange, anyLabel }: { value: Moment | ''; onChange: (m: Moment | '') => void; anyLabel?: string }) {
  const opts = anyLabel ? [{ id: '' as const, label: anyLabel }, ...MOMENTS] : MOMENTS
  return (
    <div className="flex flex-wrap gap-1.5">
      {opts.map((m) => (
        <button key={m.id || 'any'} type="button" aria-pressed={value === m.id} className={`chip px-3 py-1 text-sm ${value === m.id ? 'bg-indigo-600 text-white' : 'bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700'}`} onClick={() => onChange(m.id)}>
          {m.label}
        </button>
      ))}
    </div>
  )
}

/** Repertorio de un evento, por momentos, con flechas para ordenar */
export function Setlist({ eventId, onAdd }: { eventId: string; onAdd: (m: Moment) => void }) {
  const { data, run } = useStore()
  const [copied, setCopied] = useState(false)
  const songs = new Map(data.songs.map((s) => [s.id, s]))
  const groups = setlist(data.event_songs, eventId)
  /** Texto para pegar en WhatsApp y mandárselo a los músicos */
  const copy = async () => {
    const name = data.events.find((x) => x.id === eventId)?.name ?? ''
    const text = [
      `Repertorio · ${name}`,
      ...groups.map((g) => `\n${MOMENT_LABEL[g.moment].toUpperCase()}\n${g.items.map((l, i) => { const s = songs.get(l.song_id); return `${i + 1}. ${s?.title ?? ''}${s?.author ? ` (${s.author})` : ''}` }).join('\n')}`),
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* sin portapapeles */
    }
  }
  const move = (items: typeof data.event_songs, id: string, dir: -1 | 1) =>
    run(async () => {
      for (const c of moveSong(items, id, dir)) await db.update('event_songs', c.id, { position: c.position })
    })
  if (!groups.length) return null
  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <div key={g.moment}>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-xs font-bold tracking-wide text-indigo-700 uppercase dark:text-indigo-300">{MOMENT_LABEL[g.moment]}</span>
            <button className="inline-flex items-center gap-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-400" onClick={() => onAdd(g.moment)}>
              <Plus size={14} /> Añadir
            </button>
          </div>
          <ol className="divide-y divide-slate-100 dark:divide-slate-800">
            {g.items.map((l, i) => {
              const s = songs.get(l.song_id)
              return (
                <li key={l.id} className="flex items-center gap-2 py-1.5">
                  <span className="w-5 shrink-0 text-center text-xs tabular-nums muted">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{s?.title ?? 'Canción borrada'}</span>
                    {s?.author && <span className="block truncate text-xs muted">{s.author}</span>}
                  </span>
                  <button className="rounded-lg p-1.5 muted disabled:opacity-30" disabled={i === 0} aria-label="Subir" onClick={() => move(g.items, l.id, -1)}>
                    <ArrowUp size={16} />
                  </button>
                  <button className="rounded-lg p-1.5 muted disabled:opacity-30" disabled={i === g.items.length - 1} aria-label="Bajar" onClick={() => move(g.items, l.id, 1)}>
                    <ArrowDown size={16} />
                  </button>
                  <button className="rounded-lg p-1.5 muted" aria-label={`Quitar ${s?.title ?? 'canción'}`} onClick={() => run(() => db.remove('event_songs', l.id))}>
                    <X size={16} />
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
      ))}
      <button className="btn-ghost w-full text-sm" onClick={copy}>
        {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copiado: pégalo en WhatsApp' : 'Copiar la lista para los músicos'}
      </button>
    </div>
  )
}

/** Elegir canciones para un momento del evento con un toque. El buscador también sirve para crear una canción nueva. */
export function SongPicker({ eventId, initial }: { eventId: string; initial: Moment }) {
  const { data, run } = useStore()
  const [moment, setMoment] = useState<Moment>(initial)
  const [q, setQ] = useState('')
  const [folder, setFolder] = useState('')
  const here = data.event_songs.filter((l) => l.event_id === eventId && l.moment === moment)
  const inHere = new Map(here.map((l) => [l.song_id, l.id]))
  const needle = q.trim().toLowerCase()
  const fit = (s: Song) => (s.moment === moment ? 0 : s.moment === '' ? 1 : 2)
  const list = data.songs.filter((s) => (!folder || s.folder_id === folder) && (!needle || `${s.title} ${s.author}`.toLowerCase().includes(needle))).sort((a, b) => fit(a) - fit(b) || a.title.localeCompare(b.title))
  const exact = data.songs.some((s) => s.title.trim().toLowerCase() === needle)

  const toggle = (songId: string) =>
    run(async () => {
      const linked = inHere.get(songId)
      if (linked) await db.remove('event_songs', linked)
      else await db.insert('event_songs', [{ event_id: eventId, song_id: songId, moment, position: nextPosition(here) }])
    })
  const createAndAdd = () =>
    run(async () => {
      const [s] = await db.insert('songs', [{ title: q.trim().slice(0, 120), author: '', moment, note: '', ...(folder ? { folder_id: folder } : {}) }])
      await db.insert('event_songs', [{ event_id: eventId, song_id: s.id, moment, position: nextPosition(here) }])
      setQ('')
    })

  return (
    <div className="space-y-3">
      <MomentChips value={moment} onChange={(m) => m && setMoment(m)} />
      {data.song_folders.length > 0 && (
        <select className="input text-sm" value={folder} onChange={(e) => setFolder(e.target.value)} aria-label="Carpeta">
          <option value="">Todas las carpetas</option>
          {data.song_folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      )}
      <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca o escribe una canción nueva" aria-label="Buscar canción" />
      {needle && !exact && (
        <button className="flex w-full items-center gap-2 rounded-xl bg-indigo-50 px-3 py-2.5 text-left text-sm font-medium text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300" onClick={createAndAdd}>
          <Plus size={16} /> Añadir «{q.trim()}» a {MOMENT_LABEL[moment].toLowerCase()}
        </button>
      )}
      {!data.songs.length && !needle && <p className="text-sm muted">Aún no tienes canciones. Escribe el título de una arriba y se guardará en tu repertorio.</p>}
      <div className="max-h-[50vh] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
        {list.map((s) => {
          const on = inHere.has(s.id)
          return (
            <button key={s.id} aria-pressed={on} className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => toggle(s.id)}>
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${on ? 'bg-indigo-600 text-white' : 'ring-1 ring-slate-300 dark:ring-slate-600'}`}>{on && <Check size={14} />}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{s.title}</span>
                <span className="block truncate text-xs muted">{[s.author, s.moment && MOMENT_LABEL[s.moment]].filter(Boolean).join(' · ')}</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
