import { useState } from 'react'
import { FileJson, FileSpreadsheet, Share2 } from 'lucide-react'
import { MODULES } from '../modules/registry'
import { jsonFile, loadEverything, type ModuleBackup, saveFile, today, xlsxFile } from './download'

type Kind = 'json' | 'xlsx'

/** Prepara el archivo y lo guarda; si el móvil pide otro toque, muestra un botón para terminar */
function useSave() {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [pending, setPending] = useState<File | null>(null)
  async function finish(file: File) {
    const r = await saveFile(file)
    setPending(r === 'tap' ? file : null)
    setMsg(r === 'saved' ? `Listo: ${file.name}` : r === 'tap' ? '' : 'Cancelado.')
  }
  async function run(make: () => Promise<{ file: File; warning?: string }>) {
    if (busy) return
    setBusy(true)
    setMsg('Preparando…')
    setPending(null)
    try {
      const { file, warning } = await make()
      await finish(file)
      if (warning) setMsg((m) => `${m} ${warning}`.trim())
    } catch (e) {
      setMsg(`No se pudo preparar la descarga: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }
  return { busy, msg, pending, run, finish }
}

function Buttons({ onPick, busy }: { onPick: (k: Kind) => void; busy: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <button className="btn-ghost" disabled={busy} onClick={() => onPick('json')} title="Copia completa en .json: se puede volver a importar">
        <FileJson size={18} /> Copia
      </button>
      <button className="btn-ghost" disabled={busy} onClick={() => onPick('xlsx')} title="Hoja de cálculo para Excel, Numbers o Google Sheets">
        <FileSpreadsheet size={18} /> Excel
      </button>
    </div>
  )
}

function Status({ s }: { s: ReturnType<typeof useSave> }) {
  return (
    <>
      {s.pending && (
        <button className="btn-primary w-full" onClick={() => s.finish(s.pending!)}>
          <Share2 size={18} /> Guardar {s.pending.name}
        </button>
      )}
      {s.msg && <p className="text-sm muted" role="status">{s.msg}</p>}
    </>
  )
}

/** Descargar los datos de un módulo: copia .json (se puede importar) o Excel */
export function ModuleDownload({ backup: b }: { backup: ModuleBackup }) {
  const s = useSave()
  const pick = (k: Kind) =>
    s.run(async () => {
      const data = await b.load()
      const name = `vitalia-${b.file}-${today()}`
      return { file: k === 'json' ? jsonFile(data, `${name}.json`) : xlsxFile(b.sheets(data), `${name}.xlsx`) }
    })
  return (
    <div className="space-y-2">
      <Buttons onPick={pick} busy={s.busy} />
      <Status s={s} />
    </div>
  )
}

/** "Descargar todo": todos los módulos en un archivo */
export function DownloadEverything() {
  const s = useSave()
  const pick = (k: Kind) =>
    s.run(async () => {
      const { all, sheets, failed } = await loadEverything(MODULES)
      const name = `vitalia-todo-${today()}`
      const file = k === 'json' ? jsonFile(all, `${name}.json`) : xlsxFile(sheets, `${name}.xlsx`)
      return { file, warning: failed.length ? `No se pudieron leer: ${failed.join(', ')}.` : undefined }
    })
  return (
    <div className="space-y-2">
      <Buttons onPick={pick} busy={s.busy} />
      <Status s={s} />
    </div>
  )
}
