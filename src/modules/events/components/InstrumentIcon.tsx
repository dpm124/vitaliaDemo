const INK = '#1f2937'
const WOOD = '#b45309'
const DARK_WOOD = '#451a03'
const GOLD = '#eab308'

/** Dibujo del instrumento (centrado en 0,0, cabe en un círculo de radio ~11) */
export function InstrumentShape({ i }: { i: number }) {
  switch (i) {
    case 2: // violín
    case 3: {
      // violonchelo: igual que el violín pero más grande y oscuro
      const big = i === 3
      return (
        <g transform={`rotate(-35) scale(${big ? 1.15 : 0.95})`}>
          <rect x="-0.9" y="-13" width="1.8" height="9" fill={DARK_WOOD} />
          <ellipse cx="0" cy="-2.5" rx="3.6" ry="4" fill={big ? '#92400e' : WOOD} />
          <ellipse cx="0" cy="4" rx="4.8" ry="5.2" fill={big ? '#92400e' : WOOD} />
          <path d="M-1.6 0 Q-2.6 2 -1.6 4 M1.6 0 Q2.6 2 1.6 4" stroke={DARK_WOOD} strokeWidth="0.7" fill="none" />
          <line x1="0" y1="-12" x2="0" y2="8" stroke="#fef3c7" strokeWidth="0.5" />
          {big && <line x1="0" y1="9" x2="0" y2="12" stroke={INK} strokeWidth="1" />}
        </g>
      )
    }
    case 4: // guitarra
      return (
        <g transform="rotate(-35)">
          <rect x="-1.1" y="-14" width="2.2" height="10" fill={DARK_WOOD} />
          <circle cx="0" cy="-2" r="4.3" fill="#f59e0b" />
          <circle cx="0" cy="4.5" r="5.5" fill="#f59e0b" />
          <circle cx="0" cy="1.5" r="1.7" fill={DARK_WOOD} />
          <rect x="-2" y="6" width="4" height="1" fill={DARK_WOOD} />
        </g>
      )
    case 5: // piano
      return (
        <g>
          <rect x="-10" y="-6" width="20" height="12" rx="1.5" fill="#fff" stroke={INK} strokeWidth="1" />
          {[-5, 0, 5].map((x) => (
            <line key={x} x1={x} y1="-6" x2={x} y2="6" stroke={INK} strokeWidth="0.6" />
          ))}
          {[-7.5, -2.5, 2.5, 7.5].map((x) => (
            <rect key={x} x={x - 1.2} y="-6" width="2.4" height="7" fill={INK} />
          ))}
        </g>
      )
    case 6: // voz (micrófono)
      return (
        <g transform="rotate(20)">
          <rect x="-1.8" y="-1" width="3.6" height="12" rx="1.5" fill={INK} />
          <circle cx="0" cy="-5" r="5" fill="#94a3b8" />
          <path d="M-4 -5 H4 M0 -9 V-1 M-3 -8 L3 -2 M3 -8 L-3 -2" stroke="#475569" strokeWidth="0.6" />
        </g>
      )
    case 7: // saxofón
      return (
        <g transform="translate(-2 0)">
          <path d="M-2 -11 L-2 4 Q-2 10 3.5 10 Q8 10 8 5 L8 3" stroke={GOLD} strokeWidth="3.4" fill="none" strokeLinecap="round" />
          <path d="M5 3 L11 3 L9.5 -1 L6.5 -1 Z" fill={GOLD} />
          <path d="M-2 -11 L-5 -13" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
          {[-6, -2, 2].map((y) => (
            <circle key={y} cx="-2" cy={y} r="0.9" fill="#a16207" />
          ))}
        </g>
      )
    case 8: // trompeta
      return (
        <g>
          <rect x="-11" y="-1.4" width="15" height="2.8" rx="1" fill={GOLD} />
          <path d="M3 -2 L11 -6 L11 6 L3 2 Z" fill={GOLD} />
          {[-6, -3, 0].map((x) => (
            <rect key={x} x={x - 0.8} y="-6" width="1.6" height="4.6" fill="#a16207" />
          ))}
          <rect x="-12" y="-1" width="1.5" height="2" fill={INK} />
        </g>
      )
    case 9: // batería (tambor)
      return (
        <g>
          <path d="M-8 -2 V5 Q0 9 8 5 V-2" fill="#be123c" />
          <ellipse cx="0" cy="-2" rx="8" ry="3" fill="#fff1f2" stroke="#9f1239" strokeWidth="0.8" />
          <path d="M-6 2 L-2 5 L2 2 L6 5" stroke="#fde68a" strokeWidth="0.8" fill="none" />
          <line x1="-9" y1="-11" x2="-2" y2="-3" stroke={DARK_WOOD} strokeWidth="1.3" strokeLinecap="round" />
          <line x1="9" y1="-11" x2="2" y2="-3" stroke={DARK_WOOD} strokeWidth="1.3" strokeLinecap="round" />
        </g>
      )
    case 10: // flauta
      return (
        <g transform="rotate(-35)">
          <rect x="-1.5" y="-13" width="3" height="26" rx="1.3" fill="#cbd5e1" stroke="#64748b" strokeWidth="0.5" />
          {[-8, -4, 0, 4, 8].map((y) => (
            <circle key={y} cx="0" cy={y} r="0.8" fill="#475569" />
          ))}
        </g>
      )
    default:
      return null
  }
}
