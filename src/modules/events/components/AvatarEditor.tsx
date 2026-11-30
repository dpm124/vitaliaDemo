import { Dices, RotateCcw } from 'lucide-react'
import { BG, EXTRA, FACE, HAIR, INSTRUMENT, HAIR_COLOR, SHIRT, SKIN, fromName, randomAvatar, type AvatarOpts } from '../avatar'
import { Avatar } from './Avatar'
import { InstrumentShape } from './InstrumentIcon'
import { instrumentToDraw } from '../avatar'

type Row = { key: keyof AvatarOpts; label: string } & ({ colors: string[] } | { names: readonly string[] })
const ROWS: Row[] = [
  { key: 'instrument', label: 'Instrumento', names: INSTRUMENT },
  { key: 'hair', label: 'Peinado', names: HAIR },
  { key: 'hairColor', label: 'Color de pelo', colors: HAIR_COLOR },
  { key: 'skin', label: 'Piel', colors: SKIN },
  { key: 'extra', label: 'Complemento', names: EXTRA },
  { key: 'face', label: 'Cara', names: FACE },
  { key: 'shirt', label: 'Camiseta', colors: SHIRT },
  { key: 'bg', label: 'Fondo', colors: BG },
]

/** Editor de avatar: todo a la vista, un toque por opción, y un dado para sorprenderte */
export function AvatarEditor({ name, instruments, value, onChange }: { name: string; instruments: string; value: AvatarOpts; onChange: (o: AvatarOpts) => void }) {
  const set = (k: keyof AvatarOpts, v: number) => onChange({ ...value, [k]: v })
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4">
        <Avatar name={name || '?'} opts={value} instruments={instruments} size={88} className="ring-4 ring-pink-100 dark:ring-pink-950" />
        <div className="flex flex-col gap-2">
          <button type="button" className="btn-primary px-3 py-1.5 text-sm" onClick={() => onChange(randomAvatar())}>
            <Dices size={16} /> Sorpréndeme
          </button>
          <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => onChange(fromName(name))}>
            <RotateCcw size={16} /> El de su nombre
          </button>
        </div>
      </div>
      {ROWS.map((r) => (
        <div key={r.key}>
          <div className="mb-1 text-xs font-medium muted">{r.label}</div>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {'colors' in r
              ? r.colors.map((c, i) => (
                  <button
                    key={c}
                    type="button"
                    className={`h-8 w-8 shrink-0 rounded-full ring-offset-2 ring-offset-white dark:ring-offset-slate-900 ${value[r.key] === i ? 'ring-2 ring-indigo-600' : 'ring-1 ring-slate-200 dark:ring-slate-700'}`}
                    style={{ background: c }}
                    aria-label={`${r.label} ${i + 1}`}
                    aria-pressed={value[r.key] === i}
                    onClick={() => set(r.key, i)}
                  />
                ))
              : r.names.map((n, i) => (
                  <button
                    key={n}
                    type="button"
                    className={`flex shrink-0 flex-col items-center gap-0.5 rounded-xl p-1 ${value[r.key] === i ? 'bg-pink-100 ring-2 ring-indigo-600 dark:bg-pink-950/50' : 'bg-slate-50 dark:bg-slate-800'}`}
                    aria-label={`${r.label}: ${n}`}
                    aria-pressed={value[r.key] === i}
                    onClick={() => set(r.key, i)}
                  >
                    {r.key === 'instrument' ? (
                      <svg viewBox="-16 -16 32 32" width={40} height={40} className="rounded-full bg-white">
                        <InstrumentShape i={instrumentToDraw({ ...value, instrument: i }, instruments)} />
                      </svg>
                    ) : (
                      <Avatar name={name || '?'} opts={{ ...value, [r.key]: i }} instruments={instruments} size={40} />
                    )}
                    <span className="max-w-14 text-center text-[10px] leading-tight muted">{n === 'Según sus instrumentos' ? 'Auto' : n}</span>
                  </button>
                ))}
          </div>
        </div>
      ))}
    </div>
  )
}
