import { useState } from 'react'
import { Folder, FolderPlus, ListMusic, Plus, Settings2 } from 'lucide-react'
import { DeleteButton, Empty, Sheet } from '../../../core/ui'
import { db } from '../db'
import { useStore } from '../store'
import { MOMENT_LABEL, tagColor } from '../tags'
import type { Moment, Song } from '../types'
import { ErrorBanner } from '../components/bits'
import { MomentChips } from '../components/Repertoire'
import { TagManager } from '../components/Tags'

/** Tu repertorio: todas las canciones, para luego elegirlas en cada evento */
export function SongsPage() {
  const { data, error, clearError } = useStore()
  const [moment, setMoment] = useState<Moment | ''>('')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Song | 'new' | null>(null)
  /** carpeta elegida: '' = todas, 'none' = sin carpeta */
  const [folder, setFolder] = useState('')
  const [folders, setFolders] = useState(false)
  const folderOf = new Map(data.song_folders.map((f) => [f.id, f]))
  const inFolder = (id: string) => data.songs.filter((x) => (id === 'none' ? !x.folder_id || !folderOf.has(x.folder_id) : x.folder_id === id)).length
  const uses = new Map<string, number>()
  for (const l of data.event_songs) uses.set(l.song_id, (uses.get(l.song_id) ?? 0) + 1)
  const needle = q.trim().toLowerCase()
  const list = data.songs.filter((s) => (!folder || (folder === 'none' ? !s.folder_id || !folderOf.has(s.folder_id) : s.folder_id === folder)) && (!moment || s.moment === moment) && (!needle || `${s.title} ${s.author} ${s.note}`.toLowerCase().includes(needle)))

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Canciones</h1>
        <button className="btn-primary" onClick={() => setOpen('new')}>
          <Plus size={18} /> Nueva
        </button>
      </div>
      <ErrorBanner error={error} onClose={clearError} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <FolderCard name="Todas" color="slate" count={data.songs.length} on={folder === ''} onClick={() => setFolder('')} />
        {data.song_folders.map((f) => (
          <FolderCard key={f.id} name={f.name} color={f.color} count={inFolder(f.id)} on={folder === f.id} onClick={() => setFolder(folder === f.id ? '' : f.id)} />
        ))}
        {data.song_folders.length > 0 && inFolder('none') > 0 && <FolderCard name="Sin carpeta" color="slate" count={inFolder('none')} on={folder === 'none'} onClick={() => setFolder(folder === 'none' ? '' : 'none')} dashed />}
        <button className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 p-3 text-sm font-medium muted dark:border-slate-700" onClick={() => setFolders(true)}>
          {data.song_folders.length ? <Settings2 size={18} /> : <FolderPlus size={18} />} {data.song_folders.length ? 'Carpetas' : 'Nueva carpeta'}
        </button>
      </div>
      {data.songs.length > 0 && (
        <>
          <MomentChips value={moment} onChange={setMoment} anyLabel="Todas" />
          {data.songs.length > 8 && <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por título o autor" aria-label="Buscar canción" />}
        </>
      )}
      {!list.length && <Empty>{data.songs.length ? 'No hay canciones aquí.' : 'Guarda aquí las canciones que tocáis. Luego, en cada evento, las eliges con un toque.'}</Empty>}
      <div className="card divide-y divide-slate-100 py-1 dark:divide-slate-800">
        {list.map((s) => (
          <button key={s.id} className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => setOpen(s)}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `${tagColor(folderOf.get(s.folder_id ?? '')?.color ?? 'rose')}1f`, color: tagColor(folderOf.get(s.folder_id ?? '')?.color ?? 'rose') }}>
              <ListMusic size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{s.title}</span>
              <span className="block truncate text-xs muted">{[s.author, s.moment && MOMENT_LABEL[s.moment], !folder && folderOf.get(s.folder_id ?? '')?.name].filter(Boolean).join(' · ') || 'Sin autor'}</span>
            </span>
            {(uses.get(s.id) ?? 0) > 0 && <span className="shrink-0 text-xs muted">{uses.get(s.id)} {uses.get(s.id) === 1 ? 'evento' : 'eventos'}</span>}
          </button>
        ))}
      </div>
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open === 'new' ? 'Nueva canción' : 'Canción'}>
        {open !== null && <SongForm key={open === 'new' ? 'new' : open.id} song={open === 'new' ? undefined : open} defaultMoment={moment} defaultFolder={folder && folder !== 'none' ? folder : null} onDone={() => setOpen(null)} />}
      </Sheet>
      <Sheet open={folders} onClose={() => setFolders(false)} title="Carpetas">
        {folders && <TagManager kind="song_folders" />}
      </Sheet>
    </div>
  )
}

function FolderCard({ name, color, count, on, onClick, dashed }: { name: string; color: string; count: number; on: boolean; onClick: () => void; dashed?: boolean }) {
  const c = tagColor(color)
  return (
    <button aria-pressed={on} className={`flex items-center gap-2.5 rounded-2xl p-3 text-left transition ${dashed ? 'border border-dashed' : ''}`} style={on ? { background: c, color: '#fff', borderColor: c } : { background: `${c}14`, boxShadow: `inset 0 0 0 1px ${c}33`, borderColor: `${c}66` }} onClick={onClick}>
      <Folder size={22} style={{ color: on ? '#fff' : c }} fill={on ? '#ffffff33' : `${c}33`} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{name}</span>
        <span className={`block text-xs ${on ? 'text-white/80' : 'muted'}`}>
          {count} {count === 1 ? 'canción' : 'canciones'}
        </span>
      </span>
    </button>
  )
}

function SongForm({ song, defaultMoment, defaultFolder, onDone }: { song?: Song; defaultMoment: Moment | ''; defaultFolder: string | null; onDone: () => void }) {
  const { data, run } = useStore()
  const [folderId, setFolderId] = useState<string | null>(song ? (song.folder_id ?? null) : defaultFolder)
  const [title, setTitle] = useState(song?.title ?? '')
  const [author, setAuthor] = useState(song?.author ?? '')
  const [moment, setMoment] = useState<Moment | ''>(song?.moment ?? defaultMoment)
  const [note, setNote] = useState(song?.note ?? '')
  const [err, setErr] = useState('')
  async function save() {
    const t = title.trim()
    if (!t) return setErr('Ponle un título.')
    const row = { title: t.slice(0, 120), author: author.trim().slice(0, 120), moment, note: note.trim().slice(0, 500), ...(data.song_folders.length || song?.folder_id ? { folder_id: folderId && data.song_folders.some((f) => f.id === folderId) ? folderId : null } : {}) }
    if (await run(() => (song ? db.update('songs', song.id, row) : db.insert('songs', [row])))) onDone()
  }
  return (
    <div className="space-y-4">
      <label className="block">
        <span className="label">Título</span>
        <input className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Canon en re" autoFocus={!song} />
      </label>
      <label className="block">
        <span className="label">Autor o grupo</span>
        <input className="input" value={author} maxLength={120} onChange={(e) => setAuthor(e.target.value)} placeholder="Pachelbel" />
      </label>
      <div>
        <span className="label">Cuándo la tocáis normalmente</span>
        <MomentChips value={moment} onChange={setMoment} anyLabel="Cualquiera" />
      </div>
      {data.song_folders.length > 0 && (
        <div>
          <span className="label">Carpeta</span>
          <div className="flex flex-wrap gap-1.5">
            {[{ id: null as string | null, name: 'Ninguna', color: 'slate' }, ...data.song_folders].map((f) => {
              const on = folderId === f.id
              const c = tagColor(f.color)
              return (
                <button key={f.id ?? 'none'} type="button" aria-pressed={on} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium" style={on ? { background: c, color: '#fff' } : { color: c, background: `${c}14`, boxShadow: `inset 0 0 0 1px ${c}55` }} onClick={() => setFolderId(f.id)}>
                  <Folder size={14} /> {f.name}
                </button>
              )
            })}
          </div>
        </div>
      )}
      <label className="block">
        <span className="label">Notas</span>
        <textarea className="input min-h-16" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Tonalidad, partitura, quién canta…" />
      </label>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex gap-2">
        {song && <DeleteButton label="Borrar canción" onConfirm={() => run(() => db.remove('songs', song.id)).then((ok) => ok && onDone())} />}
        <button className="btn-primary flex-1" onClick={save}>
          Guardar
        </button>
      </div>
    </div>
  )
}
