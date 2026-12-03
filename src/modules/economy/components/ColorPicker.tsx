import { useState, type CSSProperties } from 'react'
import { Check, Palette } from 'lucide-react'
import { customColor, PALETTE, toneOf } from '../colors'

const RAINBOW = `linear-gradient(to right, ${[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 359].map((h) => customColor(h, 30)).join(', ')})`

/**
 * Elegir el color de una categoría o economía: una paleta amplia y, si ninguno convence,
 * "Hacer mi color" con dos deslizadores (gama y tono). Los colores hechos a mano se ajustan
 * solos para que se lean bien en modo claro y oscuro.
 */
export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const inPalette = PALETTE.includes(value.toLowerCase())
  const [custom, setCustom] = useState(!inPalette)
  const [{ hue, tone }, setHT] = useState(() => toneOf(value))
  const set = (h: number, t: number) => {
    setHT({ hue: h, tone: t })
    onChange(customColor(h, t))
  }

  return (
    <div>
      <span className="label">Color</span>
      <div role="radiogroup" aria-label="Paleta de colores" className="grid grid-cols-8 gap-2 sm:flex sm:flex-wrap">
        {PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={value.toLowerCase() === c}
            aria-label={`Color ${c}`}
            className={`flex aspect-square w-full items-center justify-center rounded-full text-white sm:h-8 sm:w-8 ${value.toLowerCase() === c ? 'ring-2 ring-slate-900 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-slate-900' : ''}`}
            style={{ background: c }}
            onClick={() => onChange(c)}
          >
            {value.toLowerCase() === c && <Check size={16} strokeWidth={3} />}
          </button>
        ))}
      </div>

      <button type="button" className="mt-3 flex items-center gap-2 text-sm font-medium text-indigo-700 dark:text-indigo-300" aria-expanded={custom} onClick={() => {
          if (!custom) setHT(toneOf(value))
          setCustom(!custom)
        }}>
        <Palette size={16} /> {custom ? 'Ocultar mi color' : 'Hacer mi color'}
      </button>

      {custom && (
        <div className="mt-2 space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <div className="flex items-center gap-3">
            <span className={`h-10 w-10 shrink-0 rounded-full ${inPalette ? '' : 'ring-2 ring-slate-900 ring-offset-2 ring-offset-slate-50 dark:ring-white dark:ring-offset-slate-800'}`} style={{ background: value }} />
            <span className="rounded-full px-2.5 py-1 text-sm font-semibold text-white" style={{ background: value }}>Ejemplo</span>
            <span className="text-xs muted">Se ajusta solo para que se lea bien en modo claro y oscuro.</span>
          </div>
          <label className="block">
            <span className="label">Gama</span>
            <input
              type="range"
              min={0}
              max={359}
              value={hue}
              onChange={(e) => set(Number(e.target.value), tone)}
              className="color-slider"
              style={{ background: RAINBOW, ['--thumb' as string]: customColor(hue, 30) } as CSSProperties}
            />
          </label>
          <label className="block">
            <span className="label flex justify-between"><span>Tono</span><span className="text-xs">claro → oscuro</span></span>
            <input
              type="range"
              min={0}
              max={100}
              value={tone}
              onChange={(e) => set(hue, Number(e.target.value))}
              className="color-slider"
              style={{ background: `linear-gradient(to right, ${customColor(hue, 0)}, ${customColor(hue, 50)}, ${customColor(hue, 100)})`, ['--thumb' as string]: value } as CSSProperties}
            />
          </label>
        </div>
      )}
    </div>
  )
}
