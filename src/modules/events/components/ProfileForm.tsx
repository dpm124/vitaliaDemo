import { useRef, useState } from 'react'
import { Eraser, ImagePlus, PenLine, Trash2 } from 'lucide-react'
import { db } from '../db'
import { useStore } from '../store'
import type { Profile } from '../types'

/** Reduce una imagen subida (máx. 600 px) para guardarla pequeña. Las firmas se pasan a PNG con el blanco transparente. */
async function shrink(file: File, transparentWhite: boolean): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = () => ko(new Error('No se ha podido leer la imagen.'))
      i.src = url
    })
    const k = Math.min(1, 600 / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * k)
    c.height = Math.round(img.height * k)
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0, c.width, c.height)
    if (transparentWhite) {
      const px = ctx.getImageData(0, 0, c.width, c.height)
      for (let i = 0; i < px.data.length; i += 4) if (px.data[i] > 225 && px.data[i + 1] > 225 && px.data[i + 2] > 225) px.data[i + 3] = 0
      ctx.putImageData(px, 0, 0)
      return c.toDataURL('image/png')
    }
    return c.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Datos de quien firma los documentos: nombre, DNI, ciudad, logo y firma (subida o dibujada con el dedo) */
export function ProfileForm({ onDone }: { onDone: () => void }) {
  const { data, run } = useStore()
  const p = data.profile
  const [f, setF] = useState<Omit<Profile, 'id'>>({
    issuer_name: p?.issuer_name ?? '',
    issuer_id: p?.issuer_id ?? '',
    city: p?.city ?? '',
    pay_info: p?.pay_info ?? '',
    logo: p?.logo ?? '',
    signature: p?.signature ?? '',
  })
  const [drawing, setDrawing] = useState(false)
  const [err, setErr] = useState('')
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }))

  async function upload(k: 'logo' | 'signature', file?: File) {
    if (!file) return
    try {
      const url = await shrink(file, k === 'signature')
      if (url.length > 400_000) return setErr('La imagen es demasiado grande. Prueba con otra más pequeña.')
      set(k, url)
      setErr('')
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  async function save() {
    const row = {
      issuer_name: f.issuer_name.trim().slice(0, 120),
      issuer_id: f.issuer_id.trim().slice(0, 30),
      city: f.city.trim().slice(0, 80),
      pay_info: f.pay_info.trim().slice(0, 300),
      logo: f.logo,
      signature: f.signature,
    }
    const ok = await run(() => (p ? db.update('profile', p.id, row) : db.insert('profile', [row])))
    if (ok) onDone()
  }

  return (
    <div className="space-y-4">
      <label className="block">
        <span className="label">Nombre de quien firma</span>
        <input className="input" value={f.issuer_name} maxLength={120} onChange={(e) => set('issuer_name', e.target.value)} placeholder="Laura García Pérez" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">DNI/NIE</span>
          <input className="input" value={f.issuer_id} maxLength={30} onChange={(e) => set('issuer_id', e.target.value)} />
        </label>
        <label className="block">
          <span className="label">Ciudad</span>
          <input className="input" value={f.city} maxLength={80} onChange={(e) => set('city', e.target.value)} placeholder="Villanueva" />
        </label>
      </div>
      <label className="block">
        <span className="label">Datos para pagar (opcional, para las peticiones de señal)</span>
        <input className="input" value={f.pay_info} maxLength={300} onChange={(e) => set('pay_info', e.target.value)} placeholder="Bizum al 600 000 000" />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <ImageBox label="Logo" src={f.logo} onPick={(file) => upload('logo', file)} onClear={() => set('logo', '')} />
        <div>
          <ImageBox label="Firma" src={f.signature} onPick={(file) => upload('signature', file)} onClear={() => set('signature', '')} />
          <button type="button" className="mt-1.5 inline-flex items-center gap-1 text-sm font-medium text-indigo-600 dark:text-indigo-400" onClick={() => setDrawing(true)}>
            <PenLine size={14} /> Dibujarla con el dedo
          </button>
        </div>
      </div>
      {drawing && (
        <SignaturePad
          onCancel={() => setDrawing(false)}
          onDone={(url) => {
            set('signature', url)
            setDrawing(false)
          }}
        />
      )}
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <button className="btn-primary w-full" onClick={save}>
        Guardar mis datos
      </button>
    </div>
  )
}

function ImageBox({ label, src, onPick, onClear }: { label: string; src: string; onPick: (f?: File) => void; onClear: () => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div>
      <span className="label">{label}</span>
      <div className="relative flex h-28 items-center justify-center rounded-2xl bg-white ring-1 ring-slate-200 dark:ring-slate-700">
        {src ? <img src={src} alt={label} className="max-h-24 max-w-[90%] object-contain" /> : <ImagePlus className="text-slate-300" size={28} />}
        {src && (
          <button type="button" className="absolute top-1.5 right-1.5 rounded-full bg-white/90 p-1 text-slate-500 shadow-xs" aria-label={`Quitar ${label.toLowerCase()}`} onClick={onClear}>
            <Trash2 size={14} />
          </button>
        )}
      </div>
      <button type="button" className="mt-1.5 text-sm font-medium text-indigo-600 dark:text-indigo-400" onClick={() => ref.current?.click()}>
        {src ? 'Cambiar imagen' : 'Subir imagen'}
      </button>
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onPick(e.target.files?.[0])} />
    </div>
  )
}

/** Recuadro para firmar con el dedo o el ratón */
function SignaturePad({ onDone, onCancel }: { onDone: (url: string) => void; onCancel: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const [empty, setEmpty] = useState(true)
  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * ref.current!.width, y: ((e.clientY - r.top) / r.height) * ref.current!.height }
  }
  return (
    <div className="space-y-2 rounded-2xl bg-pink-50 p-3 dark:bg-pink-950/30">
      <p className="text-sm muted">Firma aquí dentro:</p>
      <canvas
        ref={ref}
        width={600}
        height={240}
        className="w-full touch-none rounded-xl bg-white ring-1 ring-slate-200"
        onPointerDown={(e) => {
          ;(e.target as HTMLCanvasElement).setPointerCapture(e.pointerId)
          last.current = pos(e)
        }}
        onPointerMove={(e) => {
          if (!last.current) return
          const ctx = ref.current!.getContext('2d')!
          const p = pos(e)
          ctx.strokeStyle = '#1f2937'
          ctx.lineWidth = 4
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(last.current.x, last.current.y)
          ctx.lineTo(p.x, p.y)
          ctx.stroke()
          last.current = p
          setEmpty(false)
        }}
        onPointerUp={() => (last.current = null)}
      />
      <div className="flex gap-2">
        <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={onCancel}>
          Cancelar
        </button>
        <button
          type="button"
          className="btn-ghost px-3 py-1.5 text-sm"
          onClick={() => {
            ref.current!.getContext('2d')!.clearRect(0, 0, 600, 240)
            setEmpty(true)
          }}
        >
          <Eraser size={14} /> Borrar
        </button>
        <button type="button" className="btn-primary flex-1 px-3 py-1.5 text-sm" disabled={empty} onClick={() => onDone(ref.current!.toDataURL('image/png'))}>
          Usar esta firma
        </button>
      </div>
    </div>
  )
}
