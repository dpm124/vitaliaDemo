import { useId } from 'react'
import { BG, HAIR_COLOR, SHIRT, SKIN, decode, instrumentToDraw, type AvatarOpts } from '../avatar'
import { InstrumentShape } from './InstrumentIcon'

const INK = '#1f2937'

/** Avatar de un músico dibujado con SVG (ligero y sin imágenes) */
export function Avatar({ code, name, opts, instruments = '', size = 40, className = '' }: { code?: string | null; name: string; opts?: AvatarOpts; instruments?: string; size?: number; className?: string }) {
  const o = opts ?? decode(code, name)
  const clip = useId()
  const skin = SKIN[o.skin]
  const hc = HAIR_COLOR[o.hairColor]
  const inst = instrumentToDraw(o, instruments)
  const top = 'M27 44 C26 20 74 20 73 44 C66 32 57 29 50 29 C43 29 34 32 27 44 Z'

  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={`shrink-0 rounded-full ${className}`} role="img" aria-label={`Avatar de ${name}`}>
      <clipPath id={clip}>
        <circle cx="50" cy="50" r="50" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect width="100" height="100" fill={BG[o.bg]} />
        {/* pelo por detrás */}
        {o.hair === 2 && <path d="M24 46 C22 18 78 18 76 46 L79 84 C68 90 32 90 21 84 Z" fill={hc} />}
        {o.hair === 4 && <circle cx="50" cy="17" r="11" fill={hc} />}
        {o.hair === 3 && [[27, 48], [73, 48], [28, 60], [72, 60]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="8" fill={hc} />)}
        {/* cuerpo */}
        <path d="M14 100 C14 79 30 71 50 71 C70 71 86 79 86 100 Z" fill={SHIRT[o.shirt]} />
        <rect x="43" y="60" width="14" height="13" rx="4" fill={skin} />
        <circle cx="28.5" cy="49" r="5" fill={skin} />
        <circle cx="71.5" cy="49" r="5" fill={skin} />
        <ellipse cx="50" cy="47" rx="22" ry="24" fill={skin} />
        {/* pelo por delante */}
        {o.hair === 0 && <path d={top} fill={hc} opacity="0.3" />}
        {(o.hair === 1 || o.hair === 2 || o.hair === 4) && <path d={top} fill={hc} />}
        {o.hair === 3 && [[31, 34], [39, 26], [50, 23], [61, 26], [69, 34], [44, 31], [56, 31]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="8" fill={hc} />)}
        {o.hair === 5 && (
          <>
            <path d={top} fill={hc} opacity="0.3" />
            <path d="M42 34 L45 8 L50 18 L55 6 L58 34 Z" fill={hc} />
          </>
        )}
        {o.hair === 6 && <path d="M27 46 C25 18 75 18 73 46 C70 38 65 35 60 36 C55 41 44 41 39 37 C34 37 30 41 27 46 Z" fill={hc} />}
        {/* mejillas */}
        <circle cx="36" cy="56" r="4" fill="#f472b6" opacity="0.3" />
        <circle cx="64" cy="56" r="4" fill="#f472b6" opacity="0.3" />
        {/* barba (antes de la boca) */}
        {o.extra === 6 && <path d="M28 50 C30 77 70 77 72 50 C66 62 58 61 50 61 C42 61 34 62 28 50 Z" fill={hc} />}
        {/* ojos */}
        {o.face === 3 ? (
          <>
            <path d="M39 48 Q42 51 45 48" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
            <path d="M55 48 Q58 51 61 48" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="42" cy="48" r="2.8" fill={INK} />
            {o.face === 2 ? <path d="M55 48 Q58 45.5 61 48" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" /> : <circle cx="58" cy="48" r="2.8" fill={INK} />}
          </>
        )}
        {/* boca */}
        {o.face === 1 ? <path d="M42 57 Q50 68 58 57 Z" fill="#7f1d1d" /> : <path d={o.face === 3 ? 'M46 59 Q50 62 54 59' : 'M43 58 Q50 64 57 58'} stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />}
        {o.extra === 7 && <path d="M41 57 Q45 52 50 55 Q55 52 59 57 Q50 56 41 57 Z" fill={hc} />}
        {/* accesorios */}
        {o.extra === 1 && (
          <g stroke={INK} strokeWidth="2" fill="none">
            <circle cx="42" cy="48" r="6.5" />
            <circle cx="58" cy="48" r="6.5" />
            <path d="M48.5 48 L51.5 48" />
          </g>
        )}
        {o.extra === 2 && (
          <g fill="#111827">
            <rect x="34" y="43" width="14" height="9" rx="4" />
            <rect x="52" y="43" width="14" height="9" rx="4" />
            <rect x="47" y="45" width="6" height="2" />
          </g>
        )}
        {o.extra === 3 && (
          <g>
            <rect x="32" y="8" width="36" height="22" rx="5" fill={INK} />
            <rect x="32" y="23" width="36" height="5" fill="#9f1239" />
            <ellipse cx="50" cy="30" rx="31" ry="5" fill={INK} />
          </g>
        )}
        {o.extra === 4 && (
          <g fill="#ec4899">
            <path d="M66 24 L56 18 L56 30 Z" />
            <path d="M66 24 L76 18 L76 30 Z" />
            <circle cx="66" cy="24" r="3" fill="#be185d" />
          </g>
        )}
        {o.extra === 5 && (
          <g>
            <path d="M25 48 C25 12 75 12 75 48" stroke="#334155" strokeWidth="5" fill="none" />
            <rect x="19" y="40" width="11" height="18" rx="5" fill="#9f1239" />
            <rect x="70" y="40" width="11" height="18" rx="5" fill="#9f1239" />
          </g>
        )}
        {/* instrumento, como insignia */}
        {inst > 1 && (
          <g transform="translate(70 72)">
            <circle r="19" fill="#fff" stroke="#fbcfe8" strokeWidth="2.5" />
            <g transform="scale(1.35)">
              <InstrumentShape i={inst} />
            </g>
          </g>
        )}
      </g>
    </svg>
  )
}
