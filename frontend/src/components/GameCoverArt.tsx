import { useState } from 'react'
import { getGameVisual, type GameVisualMeta } from '../lib/gameVisuals'

function EditorialMotif({ motif, accent }: { motif: GameVisualMeta['motif']; accent: string }) {
  const stroke = accent
  const cream = 'rgba(245, 236, 221, 0.72)'
  const dim = 'rgba(245, 236, 221, 0.14)'

  switch (motif) {
    case 'cards':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <g transform="translate(160 106)">
            <g transform="rotate(-18) translate(-34 -14)">
              <rect x="-32" y="-48" width="64" height="96" rx="10" fill="#23201d" stroke={dim} strokeWidth="2" />
              <ellipse cx="0" cy="0" rx="19" ry="30" transform="rotate(-18)" fill="none" stroke={cream} strokeWidth="1.5" opacity="0.5" />
            </g>
            <g transform="rotate(-3) translate(-4 -18)">
              <rect x="-32" y="-48" width="64" height="96" rx="10" fill="#1e1c1a" stroke={stroke} strokeWidth="2.5" />
              <ellipse cx="0" cy="0" rx="20" ry="31" transform="rotate(-18)" fill={stroke} opacity="0.22" />
              <ellipse cx="0" cy="0" rx="20" ry="31" transform="rotate(-18)" fill="none" stroke={stroke} strokeWidth="2" />
              <circle cx="0" cy="0" r="8" fill={cream} opacity="0.88" />
            </g>
            <g transform="rotate(14) translate(28 -10)">
              <rect x="-32" y="-48" width="64" height="96" rx="10" fill="#26221f" stroke="#d48a4e" strokeWidth="2" />
              <path d="M-12 -10 L12 -10 M-8 2 L8 2 M-14 14 L14 14" stroke="#f5ecdd" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
            </g>
          </g>
        </svg>
      )
    case 'speech':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <g transform="translate(160 102)">
            <rect x="-78" y="-42" width="112" height="68" rx="18" fill="#23201d" stroke={stroke} strokeWidth="2" />
            <path d="M-42 26 L-56 46 L-18 26" fill="#23201d" stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
            <line x1="-54" y1="-16" x2="8" y2="-16" stroke={cream} strokeWidth="3" strokeLinecap="round" opacity="0.8" />
            <line x1="-54" y1="2" x2="-12" y2="2" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
            <rect x="6" y="-12" width="76" height="48" rx="14" fill="#1a1816" stroke={dim} strokeWidth="2" />
            <circle cx="28" cy="12" r="3.5" fill={cream} opacity="0.7" />
            <circle cx="44" cy="12" r="3.5" fill={cream} opacity="0.5" />
            <circle cx="60" cy="12" r="3.5" fill={stroke} />
          </g>
        </svg>
      )
    case 'glasses':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <g transform="translate(160 104)">
            <g transform="rotate(-11) translate(-34 4)">
              <path d="M-18 -38 L18 -38 L12 -4 C10 8 -10 8 -12 -4 Z" fill={stroke} opacity="0.24" stroke={stroke} strokeWidth="2" />
              <line x1="0" y1="6" x2="0" y2="38" stroke={cream} strokeWidth="2" opacity="0.75" />
              <line x1="-16" y1="38" x2="16" y2="38" stroke={cream} strokeWidth="2" strokeLinecap="round" opacity="0.75" />
            </g>
            <g transform="rotate(11) translate(34 4)">
              <path d="M-18 -38 L18 -38 L12 -4 C10 8 -10 8 -12 -4 Z" fill="#d48a4e" opacity="0.18" stroke={cream} strokeWidth="2" />
              <line x1="0" y1="6" x2="0" y2="38" stroke={cream} strokeWidth="2" opacity="0.75" />
              <line x1="-16" y1="38" x2="16" y2="38" stroke={cream} strokeWidth="2" strokeLinecap="round" opacity="0.75" />
            </g>
            <path d="M0 -48 L0 -32 M-10 -42 L10 -42" stroke={stroke} strokeWidth="2" strokeLinecap="round" opacity="0.85" />
          </g>
        </svg>
      )
    case 'crown':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <g transform="translate(160 106)">
            <circle cx="0" cy="-6" r="54" fill="none" stroke={dim} strokeWidth="1.5" strokeDasharray="4 6" />
            <path d="M-46 24 L-38 -20 L-14 2 L0 -30 L14 2 L38 -20 L46 24 Z" fill={stroke} opacity="0.22" stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
            <line x1="-46" y1="36" x2="46" y2="36" stroke={cream} strokeWidth="2.5" strokeLinecap="round" opacity="0.75" />
            <circle cx="0" cy="-30" r="4.5" fill={cream} />
            <circle cx="-38" cy="-20" r="3.5" fill={stroke} />
            <circle cx="38" cy="-20" r="3.5" fill={stroke} />
          </g>
        </svg>
      )
    case 'spark':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <g transform="translate(160 100)">
            <circle cx="0" cy="0" r="56" fill={stroke} opacity="0.08" />
            <path d="M0 -50 L11 -11 L50 0 L11 11 L0 50 L-11 11 L-50 0 L-11 -11 Z" fill={stroke} opacity="0.26" stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
            <circle cx="0" cy="0" r="7" fill={cream} opacity="0.9" />
            <circle cx="-58" cy="-28" r="3" fill={cream} opacity="0.45" />
            <circle cx="62" cy="24" r="3.5" fill={stroke} opacity="0.8" />
          </g>
        </svg>
      )
    case 'grid':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <g transform="translate(88 46)">
            {[0, 1, 2].map((r) =>
              [0, 1, 2, 3].map((c) => (
                <rect
                  key={`${r}-${c}`}
                  x={c * 37}
                  y={r * 36}
                  width="31"
                  height="28"
                  rx="4"
                  fill={r === 1 && c === 2 ? stroke : '#23201d'}
                  opacity={r === 1 && c === 2 ? 0.55 : 0.9}
                  stroke={r === 1 && c === 2 ? cream : dim}
                  strokeWidth="1.5"
                />
              )),
            )}
          </g>
        </svg>
      )
    case 'diamond':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <g transform="translate(160 100)">
            <polygon points="0,-56 88,0 0,56 -88,0" fill="none" stroke={stroke} strokeWidth="2" opacity="0.65" />
            <polygon points="0,-34 54,0 0,34 -54,0" fill={stroke} opacity="0.18" stroke={cream} strokeWidth="1.5" />
            <circle cx="0" cy="0" r="6" fill={cream} />
          </g>
        </svg>
      )
    case 'rows':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <g transform="translate(76 48)">
            {[0, 1, 2, 3].map((i) => (
              <rect
                key={i}
                x="0"
                y={i * 28}
                width={168 - i * 16}
                height="20"
                rx="6"
                fill={i === 0 ? stroke : '#23201d'}
                opacity={i === 0 ? 0.45 : 0.9}
                stroke={i === 0 ? stroke : dim}
                strokeWidth="1.5"
              />
            ))}
          </g>
        </svg>
      )
    case 'bolt':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <path d="M174 36 L118 110 L160 110 L146 166 L204 88 L162 88 Z" fill={stroke} opacity="0.28" stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
        </svg>
      )
    case 'houses':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <g transform="translate(160 108)">
            <path d="M-66 30 L-66 -4 L-36 -26 L-6 -4 L-6 30 Z" fill="#23201d" stroke={dim} strokeWidth="2" />
            <path d="M-16 30 L-16 -24 L18 -48 L52 -24 L52 30 Z" fill={stroke} opacity="0.22" stroke={stroke} strokeWidth="2.5" />
            <rect x="8" y="4" width="20" height="26" rx="2" fill={cream} opacity="0.55" />
          </g>
        </svg>
      )
  }
}

export function GameCoverArt({
  gameId,
  title,
  className = '',
  compact = false,
}: {
  gameId: string
  title: string
  className?: string
  compact?: boolean
}) {
  const visual = getGameVisual(gameId)
  const [imgFailed, setImgFailed] = useState(false)
  const showPhoto = Boolean(visual.coverImage && !imgFailed)

  return (
    <div
      className={`relative overflow-hidden bg-[#161412] ${className}`}
      style={{
        backgroundImage: showPhoto
          ? undefined
          : `radial-gradient(ellipse 85% 75% at 68% 28%, ${visual.accentSoft}, transparent 70%), linear-gradient(155deg, #211e1b 0%, #141210 100%)`,
      }}
    >
      {showPhoto ? (
        <img
          src={visual.coverImage}
          alt={title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.035]"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center p-2 transition-transform duration-300 ease-out group-hover:scale-[1.04]">
          <EditorialMotif motif={visual.motif} accent={visual.accent} />
        </div>
      )}

      {/* Subtle architectural corner mark & measured bottom scrim */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: compact
            ? 'linear-gradient(180deg, rgba(18,17,16,0.04) 0%, rgba(18,17,16,0.38) 65%, rgba(26,24,22,0.92) 100%)'
            : 'linear-gradient(180deg, rgba(18,17,16,0.05) 0%, rgba(18,17,16,0.22) 55%, rgba(26,24,22,0.94) 100%)',
        }}
      />
      <span
        className="pointer-events-none absolute left-0 top-0 h-[2px] w-full opacity-75"
        style={{ background: `linear-gradient(90deg, ${visual.accent} 0%, transparent 72%)` }}
        aria-hidden="true"
      />
    </div>
  )
}
