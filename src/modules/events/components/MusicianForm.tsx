import { useState } from 'react'
import { DeleteButton } from '../../../core/ui'
import { Pencil } from 'lucide-react'
import { decode, encode, type AvatarOpts } from '../avatar'
import { db } from '../db'
import { Avatar } from './Avatar'
import { AvatarEditor } from './AvatarEditor'
import { useStore } from '../store'
import type { Musician } from '../types'

const COMMON = ['Voz', 'Guitarra', 'Violín', 'Viola', 'Violonchelo', 'Piano', 'Teclado', 'Saxofón', 'Trompeta', 'Batería', 'Bajo', 'Flauta']

/** Dar de alta o editar un músico */
export function MusicianForm({ musician, onDone }: { musician?: Musician; onDone: () => void }) {
  const { run } = useStore()
  const [name, setName] = useState(musician?.name ?? '')
  const [instruments, setInstruments] = useState(musician?.instruments ?? '')
  const [origin, setOrigin] = useState(musician?.origin ?? '')
  const [phone, setPhone] = useState(musician?.phone ?? '')
  const [note, setNote] = useState(musician?.note ?? '')
  const [err, setErr] = useState('')
  /** null = el avatar sale del nombre (cambia al escribirlo) */
  const [custom, setCustom] = useState<AvatarOpts | null>(musician?.avatar ? decode(musician.avatar, musician.name) : null)
  const [editingAvatar, setEditingAvatar] = useState(false)

  const list = instruments.split(',').map((x) => x.trim()).filter(Boolean)
  function toggle(i: string) {
    const has = list.some((x) => x.toLowerCase() === i.toLowerCase())
    setInstruments((has ? list.filter((x) => x.toLowerCase() !== i.toLowerCase()) : [...list, i]).join(', '))
  }

  async function save() {
    const n = name.trim()
    if (!n) return setErr('Pon su nombre.')
    const row = { name: n.slice(0, 80), instruments: list.join(', ').slice(0, 120), origin: origin.trim().slice(0, 80), phone: phone.trim().slice(0, 30), note: note.trim().slice(0, 500) }
    const avatar = custom ? encode(custom) : ''
    // la columna avatar solo se envía si hace falta (así guardar funciona aunque aún no exista)
    const withAvatar = avatar !== (musician?.avatar ?? '')
    const ok = await run(async () => {
      if (musician) return db.update('musicians', musician.id, withAvatar ? { ...row, avatar } : row)
      const [created] = await db.insert('musicians', [row])
      if (withAvatar) await db.update('musicians', created.id, { avatar })
    })
    if (ok) onDone()
  }

  return (
    <div className="space-y-4">
      {editingAvatar ? (
        <AvatarEditor name={name} instruments={list.join(', ')} value={custom ?? decode('', name)} onChange={setCustom} />
      ) : (
        <button type="button" className="flex items-center gap-3 text-left" onClick={() => setEditingAvatar(true)}>
          <Avatar name={name || '?'} opts={custom ?? undefined} instruments={list.join(', ')} size={64} />
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 dark:text-indigo-400">
            <Pencil size={14} /> Personalizar avatar
          </span>
        </button>
      )}
      <label className="block">
        <span className="label">Nombre</span>
        <input className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Carlos Martín" autoFocus={!musician} />
      </label>
      <div>
        <label className="block">
          <span className="label">Instrumentos (opcional)</span>
          <input className="input" value={instruments} maxLength={120} onChange={(e) => setInstruments(e.target.value)} placeholder="Violín, Viola" />
        </label>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {COMMON.map((i) => {
            const on = list.some((x) => x.toLowerCase() === i.toLowerCase())
            return (
              <button key={i} type="button" className={`chip px-2.5 py-1 text-xs ${on ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`} onClick={() => toggle(i)}>
                {i}
              </button>
            )
          })}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">De dónde viene</span>
          <input className="input" value={origin} maxLength={80} onChange={(e) => setOrigin(e.target.value)} placeholder="Toledo" />
        </label>
        <label className="block">
          <span className="label">Teléfono</span>
          <input className="input" type="tel" value={phone} maxLength={30} onChange={(e) => setPhone(e.target.value)} placeholder="600 123 456" />
        </label>
      </div>
      <label className="block">
        <span className="label">Otros datos (opcional)</span>
        <textarea className="input min-h-16" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Repertorio, disponibilidad, lo que suele cobrar…" />
      </label>
      <p className="text-xs muted">Solo el nombre es obligatorio; lo demás, si quieres.</p>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex gap-2">
        {musician && <DeleteButton label="Borrar músico" onConfirm={() => run(() => db.remove('musicians', musician.id)).then((ok) => ok && onDone())} />}
        <button className="btn-primary flex-1" onClick={save}>
          Guardar
        </button>
      </div>
    </div>
  )
}
