import { useRef, useState } from 'react'
import { ModuleDownload } from '../../../core/DataDownload'
import { pickModule } from '../../../core/download'
import { economyBackup } from '../backup'
import { Pencil, Plus, Upload } from 'lucide-react'
import { money, monthName, parseAmount } from '../../../core/format'
import { DeleteButton, Empty, PageHeader, Sheet } from '../../../core/ui'
import { db } from '../db'
import { importData } from '../importExport'
import { MAX_IMPORT_BYTES, parseBackup } from '../validate'
import { useStore } from '../store'
import type { Category, Economy, Kind, Mode, Recurring } from '../types'

const COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#22c55e', '#eab308', '#f97316', '#ef4444', '#ec4899', '#a855f7', '#64748b']

export function SettingsPage() {
  return (
    <div className="space-y-4">
      <PageHeader title="Ajustes" />
      <Goals />
      <Economies />
      <Categories />
      <Fixed />
      <DataSection />
    </div>
  )
}

function Section({ title, desc, action, children }: { title: string; desc?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {desc && <p className="text-sm muted">{desc}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function AddBtn({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button className="btn-ghost shrink-0 px-3 py-1.5 text-sm" onClick={onClick}>
      <Plus size={16} /> {label}
    </button>
  )
}

/* ---------- Metas ---------- */
function Goals() {
  const { data, run } = useStore()
  const [s, setS] = useState(data.settings)
  const [text, setText] = useState({
    savings_value: String(data.settings.savings_value).replace('.', ','),
    invest_value: String(data.settings.invest_value).replace('.', ','),
  })
  const [saved, setSaved] = useState(false)
  const dirty = JSON.stringify(s) !== JSON.stringify(data.settings)
  const row = (label: string, modeKey: 'savings_mode' | 'invest_mode', valKey: 'savings_value' | 'invest_value') => (
    <div>
      <span className="label">{label}</span>
      <div className="flex gap-2">
        <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm dark:bg-slate-800">
          {(['fixed', 'percent'] as Mode[]).map((m) => (
            <button key={m} className={`rounded-lg px-3 py-1.5 font-medium ${s[modeKey] === m ? 'bg-white shadow-xs dark:bg-slate-700' : 'muted'}`} onClick={() => setS({ ...s, [modeKey]: m })}>
              {m === 'fixed' ? '€ fijo' : '% ingresos'}
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <input
            className="input pr-10"
            inputMode="decimal"
            value={text[valKey]}
            onChange={(e) => {
              setText({ ...text, [valKey]: e.target.value })
              const n = parseAmount(e.target.value || '0')
              if (Number.isFinite(n) && n >= 0) setS({ ...s, [valKey]: n })
            }}
            aria-label={label}
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 muted">{s[modeKey] === 'fixed' ? '€' : '%'}</span>
        </div>
      </div>
    </div>
  )
  return (
    <Section title="Metas mensuales" desc="Lo que apartas cada mes antes de gastar. Elige una cantidad fija o un porcentaje de tus ingresos y cámbialo cuando quieras.">
      {row('Ahorro', 'savings_mode', 'savings_value')}
      {row('Inversión', 'invest_mode', 'invest_value')}
      <button
        className="btn-primary w-full"
        disabled={!dirty}
        onClick={() =>
          run(async () => {
            await db.saveSettings(s)
            setSaved(true)
            setTimeout(() => setSaved(false), 2000)
          })
        }
      >
        {saved ? 'Guardado ✓' : 'Guardar metas'}
      </button>
    </Section>
  )
}

/* ---------- Economías ---------- */
function Economies() {
  const { data } = useStore()
  const [edit, setEdit] = useState<Economy | 'new' | null>(null)
  return (
    <Section title="Economías" desc="Libretas separadas. Marca como “la paga otra persona” la de la universidad para llevar las cuentas con tus padres." action={<AddBtn label="Nueva" onClick={() => setEdit('new')} />}>
      <ul className="space-y-1.5">
        {[...data.economies].sort((a, b) => a.sort - b.sort).map((e) => (
          <li key={e.id}>
            <button className="flex w-full items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5 text-left dark:bg-slate-800/60" onClick={() => setEdit(e)}>
              <span className="h-3 w-3 rounded-full" style={{ background: e.color }} />
              <span className="flex-1 font-medium">{e.name}</span>
              {e.settlement && <span className="text-xs muted">La paga {e.settlement_label}</span>}
              <Pencil size={15} className="muted" />
            </button>
          </li>
        ))}
      </ul>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Nueva economía' : 'Editar economía'}>
        {edit && <EconomyForm key={edit === 'new' ? 'n' : edit.id} eco={edit === 'new' ? null : edit} onDone={() => setEdit(null)} />}
      </Sheet>
    </Section>
  )
}

function EconomyForm({ eco, onDone }: { eco: Economy | null; onDone: () => void }) {
  const { data, run } = useStore()
  const [name, setName] = useState(eco?.name ?? '')
  const [color, setColor] = useState(eco?.color ?? COLORS[1])
  const [settlement, setSettlement] = useState(eco?.settlement ?? false)
  const [who, setWho] = useState(eco?.settlement_label || 'mis padres')
  const count = eco ? data.transactions.filter((t) => t.economy_id === eco.id).length : 0
  async function save() {
    if (!name.trim()) return
    const row = { name: name.trim(), color, settlement, settlement_label: settlement ? who.trim() : '' }
    await run(() => (eco ? db.update('economies', eco.id, row) : db.insert('economies', [{ ...row, sort: data.economies.length }])))
    onDone()
  }
  return (
    <div className="space-y-3">
      <div>
        <label className="label" htmlFor="ecn">Nombre</label>
        <input id="ecn" maxLength={60} className="input" autoFocus placeholder="Ej.: Universidad" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <ColorPicker value={color} onChange={setColor} />
      <label className="flex items-start gap-3 rounded-xl bg-slate-100 p-3 text-sm dark:bg-slate-800">
        <input type="checkbox" className="mt-0.5 h-5 w-5 accent-indigo-600" checked={settlement} onChange={(e) => setSettlement(e.target.checked)} />
        <span>
          <b>La paga otra persona.</b> Cada mes se calcula lo que te deben o lo que debes, y el saldo pasa al mes siguiente.
        </span>
      </label>
      {settlement && (
        <div>
          <label className="label" htmlFor="ecw">¿Quién la paga?</label>
          <input id="ecw" maxLength={60} className="input" value={who} onChange={(e) => setWho(e.target.value)} />
        </div>
      )}
      <div className="flex gap-2">
        {eco && data.economies.length > 1 && <DeleteButton onConfirm={async () => { await run(() => db.remove('economies', eco.id)); onDone() }} />}
        <button className="btn-primary flex-1" onClick={save}>Guardar</button>
      </div>
      {eco && count > 0 && <p className="text-xs muted">Borrarla elimina también sus {count} movimientos.</p>}
    </div>
  )
}

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div>
      <span className="label">Color</span>
      <div className="flex flex-wrap gap-2">
        {COLORS.map((c) => (
          <button key={c} className={`h-8 w-8 rounded-full ${value === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900' : ''}`} style={{ background: c }} onClick={() => onChange(c)} aria-label={c} />
        ))}
      </div>
    </div>
  )
}

/* ---------- Categorías ---------- */
function Categories() {
  const { data } = useStore()
  const [kind, setKind] = useState<Kind>('expense')
  const [edit, setEdit] = useState<Category | 'new' | null>(null)
  const list = data.categories.filter((c) => c.kind === kind).sort((a, b) => Number(a.archived) - Number(b.archived) || a.sort - b.sort)
  return (
    <Section title="Categorías" desc="Una lista común para todas tus economías." action={<AddBtn label="Nueva" onClick={() => setEdit('new')} />}>
      <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm dark:bg-slate-800">
        {(['expense', 'income'] as Kind[]).map((k) => (
          <button key={k} className={`rounded-lg py-1.5 font-medium ${kind === k ? 'bg-white shadow-xs dark:bg-slate-700' : 'muted'}`} onClick={() => setKind(k)}>
            {k === 'expense' ? 'Gastos' : 'Ingresos'}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {list.map((c) => (
          <button key={c.id} className={`chip flex items-center gap-1.5 ring-1 ring-slate-200 dark:ring-slate-800 ${c.archived ? 'opacity-40' : ''}`} onClick={() => setEdit(c)}>
            <span>{c.icon}</span> {c.name}
            <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
          </button>
        ))}
      </div>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Nueva categoría' : 'Editar categoría'}>
        {edit && <CategoryForm key={edit === 'new' ? 'n' : edit.id} cat={edit === 'new' ? null : edit} kind={kind} onDone={() => setEdit(null)} />}
      </Sheet>
    </Section>
  )
}

function CategoryForm({ cat, kind, onDone }: { cat: Category | null; kind: Kind; onDone: () => void }) {
  const { data, run } = useStore()
  const [name, setName] = useState(cat?.name ?? '')
  const [icon, setIcon] = useState(cat?.icon ?? '🏷️')
  const [color, setColor] = useState(cat?.color ?? COLORS[0])
  const [archived, setArchived] = useState(cat?.archived ?? false)
  const used = cat ? data.transactions.filter((t) => t.category_id === cat.id).length : 0
  async function save() {
    if (!name.trim()) return
    const row = { name: name.trim(), icon: icon.trim() || '🏷️', color, archived }
    await run(() => (cat ? db.update('categories', cat.id, row) : db.insert('categories', [{ ...row, kind, sort: data.categories.length }])))
    onDone()
  }
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="w-20">
          <label className="label" htmlFor="cicon">Icono</label>
          <input id="cicon" className="input text-center text-xl" value={icon} onChange={(e) => setIcon(e.target.value)} maxLength={4} />
        </div>
        <div className="flex-1">
          <label className="label" htmlFor="cname">Nombre</label>
          <input id="cname" maxLength={60} className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      </div>
      <ColorPicker value={color} onChange={setColor} />
      {cat && (
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-indigo-600" checked={archived} onChange={(e) => setArchived(e.target.checked)} />
          Ocultar al añadir movimientos (se conserva en los antiguos)
        </label>
      )}
      <div className="flex gap-2">
        {cat && <DeleteButton onConfirm={async () => { await run(() => db.remove('categories', cat.id)); onDone() }} />}
        <button className="btn-primary flex-1" onClick={save}>Guardar</button>
      </div>
      {used > 0 && <p className="text-xs muted">Se usa en {used} movimientos. Si la borras quedarán “sin categoría”; mejor ocúltala.</p>}
    </div>
  )
}

/* ---------- Fijos ---------- */
function Fixed() {
  const { data } = useStore()
  const [edit, setEdit] = useState<Recurring | null>(null)
  const cats = new Map(data.categories.map((c) => [c.id, c]))
  const ecos = new Map(data.economies.map((e) => [e.id, e]))
  return (
    <Section title="Fijos de cada mes" desc="Se añaden solos al empezar cada mes. Para crear uno, marca “Fijo” al añadir un movimiento.">
      {data.recurring.length === 0 ? (
        <Empty>No tienes movimientos fijos.</Empty>
      ) : (
        <ul className="space-y-1.5">
          {data.recurring.map((r) => (
            <li key={r.id}>
              <button className={`flex w-full items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5 text-left dark:bg-slate-800/60 ${r.active ? '' : 'opacity-50'}`} onClick={() => setEdit(r)}>
                <span>{(r.category_id && cats.get(r.category_id)?.icon) || '🔁'}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{r.description || (r.category_id && cats.get(r.category_id)?.name) || 'Fijo'}</span>
                  <span className="block text-xs muted">Día {r.day} · {ecos.get(r.economy_id)?.name}{r.active ? '' : ' · pausado'}</span>
                </span>
                <span className={`font-semibold tabular-nums ${r.kind === 'income' ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>{r.kind === 'income' ? '+' : '−'}{money(r.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title="Editar fijo">
        {edit && <FixedForm key={edit.id} r={edit} onDone={() => setEdit(null)} />}
      </Sheet>
    </Section>
  )
}

function FixedForm({ r, onDone }: { r: Recurring; onDone: () => void }) {
  const { data, run } = useStore()
  const [desc, setDesc] = useState(r.description)
  const [amount, setAmount] = useState(String(r.amount).replace('.', ','))
  const [day, setDay] = useState(r.day)
  const [cat, setCat] = useState(r.category_id ?? '')
  const [active, setActive] = useState(r.active)
  async function save() {
    const n = parseAmount(amount)
    if (!Number.isFinite(n)) return
    await run(() => db.update('recurring', r.id, { description: desc.trim(), amount: n, day: Math.max(1, Math.min(28, day)), category_id: cat || null, active }))
    onDone()
  }
  return (
    <div className="space-y-3">
      <div>
        <label className="label" htmlFor="fdesc">Concepto</label>
        <input id="fdesc" maxLength={200} className="input" value={desc} onChange={(e) => setDesc(e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="famt">Cantidad (€)</label>
          <input id="famt" className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="fday">Día del mes</label>
          <input id="fday" className="input" type="number" min={1} max={28} value={day} onChange={(e) => setDay(Number(e.target.value))} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="fcat">Categoría</label>
        <select id="fcat" className="input" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Sin categoría</option>
          {data.categories.filter((c) => c.kind === r.kind).map((c) => (
            <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
          ))}
        </select>
      </div>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" className="h-5 w-5 accent-indigo-600" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Activo (si lo desactivas deja de añadirse)
      </label>
      <p className="text-xs muted">Desde {monthName(r.start_month)}. Los cambios se aplican a partir del próximo mes; los meses ya añadidos no cambian.</p>
      <div className="flex gap-2">
        <DeleteButton onConfirm={async () => { await run(() => db.remove('recurring', r.id)); onDone() }} />
        <button className="btn-primary flex-1" onClick={save}>Guardar</button>
      </div>
    </div>
  )
}

/* ---------- Datos ---------- */
function DataSection() {
  const { data, run } = useStore()
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  async function onFile(f: File) {
    if (f.size > MAX_IMPORT_BYTES) return setMsg('El archivo es demasiado grande (máximo 5 MB).')
    setMsg('Importando…')
    try {
      let raw: unknown
      try {
        raw = JSON.parse(await f.text())
      } catch {
        return setMsg('El archivo no es un JSON válido.')
      }
      const b = parseBackup(pickModule(raw, 'economy'))
      let res: Awaited<ReturnType<typeof importData>> | undefined
      await run(async () => {
        res = await importData(b, data)
      })
      setMsg(res ? `Importados ${res.transactions} movimientos y ${res.positions} saldos.` : 'No se pudo importar.')
    } catch (e) {
      setMsg((e as Error).message)
    }
  }
  return (
    <Section title="Tus datos" desc="Descarga una copia de seguridad (también desde tu perfil, arriba a la derecha) o importa datos (por ejemplo, los de tu antiguo Google Sheets).">
      <ModuleDownload backup={economyBackup} />
      <button className="btn-ghost w-full" onClick={() => file.current?.click()}><Upload size={18} /> Importar</button>
      <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      {msg && <p className="text-sm muted">{msg}</p>}
    </Section>
  )
}
