import { closingText, euros, eventRows, introText, KIND_TITLE, longDate, payRows, shortDate } from '../docs'
import type { DocData, DocKind, Profile } from '../types'

const WINE = '#9f1239'

/** Vista previa del documento (se parece al PDF; los colores van fijos para que se vea igual en modo oscuro) */
export function DocPreview({ kind, d, number, profile }: { kind: DocKind; d: DocData; number: string; profile: Profile | null }) {
  const extra = d.extra
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  return (
    <div className="@container w-full">
      <div className="relative aspect-[210/297] w-full overflow-hidden rounded-xl bg-white text-[#1f2937] shadow-md ring-1 ring-slate-200 dark:ring-slate-700" style={{ fontSize: 'clamp(7px, 2.6cqw, 13px)' }}>
        <div className="h-[1.7%]" style={{ background: WINE }} />
        <div className="h-[0.4%] bg-[#fbcfe8]" />
        <div className="px-[8.5%] pt-[3%]">
          <div className="flex items-start justify-between gap-2">
            {profile?.logo ? <img src={profile.logo} alt="" className="h-[4.2em] w-auto object-contain" /> : <span />}
            <div className="text-right">
              <div className="text-[1.35em] font-bold" style={{ color: WINE }}>
                {KIND_TITLE[kind]}
              </div>
              <div className="text-[0.8em] text-[#6b7280]">Servicio musical</div>
              <div className="text-[0.7em] text-[#6b7280]">
                Nº {number} · {shortDate(d.issuedOn)}
              </div>
            </div>
          </div>
          <p className="mt-[3%] text-[0.82em] leading-snug">{introText(kind, d, profile)}</p>
          <div className="mt-[2.5%] flex items-center justify-between rounded-lg border border-[#fbcfe8] bg-[#fdf2f8] px-[3%] py-[2%]">
            <div>
              <div className="text-[0.62em] font-bold" style={{ color: WINE }}>
                {kind === 'receipt' ? 'IMPORTE RECIBIDO' : 'SEÑAL PARA RESERVAR LA FECHA'}
              </div>
              <div className="text-[1.5em] font-bold" style={{ color: WINE }}>
                {euros(d.amount)}
              </div>
            </div>
            <div className="text-right text-[0.75em]">
              <div>{kind === 'receipt' ? [d.method, d.payDate && `el ${shortDate(d.payDate)}`].filter(Boolean).join(' · ') : d.payDate && `Antes del ${shortDate(d.payDate)}`}</div>
              {d.pending > 0 && <div className="text-[#6b7280]">Pendiente: {euros(d.pending)}</div>}
            </div>
          </div>
          <div className="mt-[2.5%] grid grid-cols-2 gap-[3%]">
            <Card title="DATOS DEL EVENTO" rows={eventRows(d)} />
            <Card title={kind === 'receipt' ? 'DETALLE DEL PAGO' : 'DETALLE DE LA SEÑAL'} rows={payRows(kind, d)} />
          </div>
          {extra.length > 0 && (
            <div className="mt-[2.5%]">
              <div className="text-[0.65em] font-bold" style={{ color: WINE }}>
                OTRAS CONDICIONES
              </div>
              <ul className="list-inside list-disc text-[0.75em] marker:text-[#9f1239]">
                {extra.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-[2.5%] text-[0.75em] leading-snug text-[#374151]">{closingText(kind, profile)}</p>
          <div className="mt-[4%] grid grid-cols-2 gap-[8%] text-center text-[0.7em]">
            <div>
              <div className="text-[#6b7280]">Prestadora del servicio</div>
              <div className="flex h-[3.6em] items-end justify-center">{profile?.signature && <img src={profile.signature} alt="" className="max-h-full w-auto object-contain" />}</div>
              <div className="border-t border-[#d1d5db] pt-1 text-[1.1em]">{profile?.issuer_name}</div>
            </div>
            <div>
              <div className="text-[#6b7280]">{kind === 'receipt' ? 'Persona que realiza el pago' : 'Conforme, el cliente'}</div>
              <div className="h-[3.6em]" />
              <div className="border-t border-[#d1d5db] pt-1 text-[1.1em]">{d.client}</div>
            </div>
          </div>
          <p className="mt-[4%] text-center text-[0.75em] text-[#374151]">
            En {d.city || '________'}, a {longDate(d.issuedOn)}
          </p>
        </div>
      </div>
    </div>
  )
}

function Card({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <div className="rounded-lg border border-[#fbcfe8] bg-white p-[3.5%]">
      <div className="mb-1 text-[0.7em] font-bold" style={{ color: WINE }}>
        {title}
      </div>
      {rows.map(([k, v]) => (
        <div key={k} className="mb-1">
          <div className="text-[0.65em] text-[#6b7280]">{k}</div>
          <div className="text-[0.8em] font-bold whitespace-pre-line">{v}</div>
        </div>
      ))}
    </div>
  )
}
