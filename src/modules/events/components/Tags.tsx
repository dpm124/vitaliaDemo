import { useState } from 'react'
import { Check, Plus, Trash2 } from 'lucide-react'
import { db } from '../db'
import { useStore } from '../store'
import { useCreateTag } from '../useCreateTag'
import { COLOR_KEYS, DEFAULT_TAGS, TAG_COLORS, tagColor } from '../tags'
import type { Tag } from '../types'

/** Etiqueta pintada con su color */
export function TagChip({ tag, small }: { tag: Pick<Tag, 'name' | 'color'>; small?: boolean }) {
  const c = tagColor(tag.color)
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-medium ${small ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'}`} style={{ background: `${c}1f`, color: c }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
      {tag.name}
    </span>
  )
}

/** Elegir el color de una etiqueta */
function ColorDots({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Color">
      {COLOR_KEYS.map((k) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} aria-label={TAG_COLORS[k].label} className="flex h-7 w-7 items-center justify-center rounded-full text-white" style={{ background: TAG_COLORS[k].dot }} onClick={() => onChange(k)}>
          {value === k && <Check size={14} />}
        </button>
      ))}
    </div>
  )
}

/** Elegir las etiquetas de un evento con un toque. Sin etiquetas aún, propone las típicas. */
export function TagPicker({ selected, onChange }: { selected: string[]; onChange: (ids: string[]) => void }) {
  const { data, run } = useStore()
  const create = useCreateTag()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [color, setColor] = useState(() => COLOR_KEYS.find((k) => !data.tags.some((t) => t.color === k)) ?? 'violet')
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])
  const add = async (n: string, c: string) => {
    if (!n.trim()) return
    const same = data.tags.find((t) => t.name.toLowerCase() === n.trim().toLowerCase())
    const id = same?.id ?? (await create(n, c))
    if (id && !selected.includes(id)) onChange([...selected, id])
  }
  /** La primera vez se crean todas las típicas de golpe (luego puedes borrar las que no uses) y se marca la elegida */
  const seed = async (picked: string) => {
    let ids: string[] = []
    await run(async () => {
      const rows = await db.insert('tags', DEFAULT_TAGS)
      ids = rows.filter((r) => r.name === picked).map((r) => r.id)
    })
    if (ids.length) onChange([...selected, ...ids])
  }
  const used = new Set(data.tags.map((t) => t.name.toLowerCase()))
  const suggestions = data.tags.length ? [] : DEFAULT_TAGS.filter((t) => !used.has(t.name.toLowerCase()))

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {data.tags.map((t) => {
          const on = selected.includes(t.id)
          const c = tagColor(t.color)
          return (
            <button key={t.id} type="button" aria-pressed={on} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium transition" style={on ? { background: c, color: '#fff' } : { color: c, background: `${c}14`, boxShadow: `inset 0 0 0 1px ${c}55` }} onClick={() => toggle(t.id)}>
              {on && <Check size={14} />}
              {t.name}
            </button>
          )
        })}
        {suggestions.map((t) => (
          <button key={t.name} type="button" className="inline-flex items-center gap-1 rounded-full border border-dashed px-3 py-1.5 text-sm font-medium" style={{ color: tagColor(t.color), borderColor: tagColor(t.color) }} onClick={() => seed(t.name)}>
            <Plus size={14} />
            {t.name}
          </button>
        ))}
        {!adding && (
          <button type="button" className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1.5 text-sm font-medium muted dark:bg-slate-800" onClick={() => setAdding(true)}>
            <Plus size={14} /> Otra
          </button>
        )}
      </div>
      {adding && (
        <div className="space-y-2 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <input className="input" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="Ej.: Bautizo, Aniversario…" autoFocus aria-label="Nombre de la etiqueta" />
          <ColorDots value={color} onChange={setColor} />
          <div className="flex gap-2">
            <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setAdding(false)}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn-primary flex-1 px-3 py-1.5 text-sm"
              disabled={!name.trim()}
              onClick={async () => {
                await add(name, color)
                setName('')
                setAdding(false)
              }}
            >
              Añadir etiqueta
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Cambiar nombre y color de las etiquetas (o de las carpetas de canciones), o borrarlas */
export function TagManager({ kind = 'tags' }: { kind?: 'tags' | 'song_folders' }) {
  const { data, run } = useStore()
  const items = kind === 'tags' ? data.tags : data.song_folders
  const count = (id: string) => (kind === 'tags' ? data.event_tags.filter((l) => l.tag_id === id).length : data.songs.filter((x) => x.folder_id === id).length)
  const noun = kind === 'tags' ? { one: 'evento', many: 'eventos', item: 'etiqueta', empty: 'Aún no tienes etiquetas. Créalas aquí o al crear un evento.', ph: 'Ej.: Bautizo', max: 30 } : { one: 'canción', many: 'canciones', item: 'carpeta', empty: 'Aún no tienes carpetas. Crea una para ordenar tus canciones.', ph: 'Ej.: Religiosas', max: 40 }
  const [name, setName] = useState('')
  const nextColor = (taken: { color: string }[]) => COLOR_KEYS.find((k) => !taken.some((t) => t.color === k)) ?? 'violet'
  const [color, setColor] = useState(() => nextColor(items))
  return (
    <div className="space-y-4">
      {!items.length && <p className="text-sm muted">{noun.empty}</p>}
      {items.map((t) => (
        <TagRow key={t.id} tag={t} uses={count(t.id)} noun={noun} onSave={(row) => run(() => db.update(kind, t.id, row))} onDelete={() => run(() => db.remove(kind, t.id))} />
      ))}
      <div className="space-y-2 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
        <span className="label">Nueva {noun.item}</span>
        <input className="input" value={name} maxLength={noun.max} onChange={(e) => setName(e.target.value)} placeholder={noun.ph} aria-label={`Nombre de la nueva ${noun.item}`} />
        <ColorDots value={color} onChange={setColor} />
        <button
          type="button"
          className="btn-primary w-full"
          disabled={!name.trim()}
          onClick={async () => {
            const ok = await run(() => db.insert(kind, [{ name: name.trim().slice(0, noun.max), color }]))
            if (ok) {
              setName('')
              setColor(nextColor([...items, { color }]))
            }
          }}
        >
          <Plus size={16} /> Añadir
        </button>
      </div>
    </div>
  )
}

function TagRow({ tag, uses, noun, onSave, onDelete }: { tag: Pick<Tag, 'id' | 'name' | 'color'>; uses: number; noun: { one: string; many: string }; onSave: (row: { name: string; color: string }) => void; onDelete: () => void }) {
  const [name, setName] = useState(tag.name)
  const [sure, setSure] = useState(false)
  return (
    <div className="space-y-2 border-b border-slate-100 pb-4 dark:border-slate-800">
      <div className="flex items-center gap-2">
        <input
          className="input flex-1"
          value={name}
          maxLength={30}
          aria-label="Nombre"
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            const n = name.trim()
            if (n && n !== tag.name) onSave({ name: n, color: tag.color })
            else setName(tag.name)
          }}
        />
        <button type="button" className={`rounded-xl p-2.5 ${sure ? 'bg-rose-600 text-white' : 'muted'}`} aria-label={sure ? 'Confirmar borrado' : `Borrar ${tag.name}`} onClick={() => (sure ? onDelete() : setSure(true))}>
          <Trash2 size={16} />
        </button>
      </div>
      {sure && <p className="text-xs text-rose-600">Pulsa otra vez para borrarla{uses ? ` (se quitará de ${uses} ${uses === 1 ? noun.one : noun.many})` : ''}.</p>}
      <ColorDots value={tag.color} onChange={(c) => onSave({ name: tag.name, color: c })} />
    </div>
  )
}
