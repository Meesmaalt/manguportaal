import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Landmark, Coins, X } from 'lucide-react'
import { ACTION_META, CardFace } from './DealCards'
import { COLOR_STYLE, RENT_BY_COUNT, SET_SIZE, type DealCard } from './types'
import { rememberFlightOrigin } from './flightOrigin'

/** Vajuta kaarti → avaneb selge eelvaade koos täpse üüritabeli või tegevuse kirjeldusega. */
export default function DealHandCard({ card, disabled, selected, discarding, onSelect, onPlay }: {
  card: DealCard; disabled: boolean; selected: boolean; discarding: boolean;
  onSelect: () => void; onPlay: (bank?: boolean) => void;
}) {
  const root = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => { if (disabled || discarding) setOpen(false) }, [disabled, discarding])
  useEffect(() => {
    if (!open) return
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [open])
  function play(bank: boolean) {
    const r = root.current?.getBoundingClientRect()
    if (r) rememberFlightOrigin(card.id, { x: r.left + r.width / 2, y: r.top + 90 })
    setOpen(false)
    onPlay(bank)
  }
  const isMoney = card.kind === 'money'
  const isAction = card.kind === 'action'
  const rentSteps = card.kind === 'property' ? (RENT_BY_COUNT[card.color] || []).slice(1) : []

  return <div ref={root} className="deal-hand-card" data-deal-hand-card={card.id}>
    <CardFace card={card} large selected={selected} disabled={disabled} onClick={() => discarding ? onSelect() : setOpen(true)}/>
    {open && createPortal(<div className="deal-sheet-backdrop" role="dialog" aria-modal="true" aria-label="Vali kaardi käik" onClick={() => setOpen(false)}>
      <div className="deal-sheet" onClick={e => e.stopPropagation()}>
        <button type="button" className="deal-sheet-close" aria-label="Sulge" onClick={() => setOpen(false)}><X size={18}/></button>
        <div className="deal-sheet-card"><CardFace card={card} large/></div>

        {card.kind === 'property' && (
          <div className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-center tabular-nums">
            <p className="text-[11px] uppercase tracking-wider text-white/55 font-bold mb-1.5">
              {COLOR_STYLE[card.color].label} · komplekt {SET_SIZE[card.color]} tk
            </p>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {rentSteps.map((r, i) => (
                <span key={i} className={`px-2 py-1 rounded-lg text-xs font-bold border ${
                  i === rentSteps.length - 1
                    ? 'border-[#d48a4e]/50 bg-[#d48a4e]/15 text-[#d48a4e]'
                    : 'border-white/12 bg-white/5 text-white/85'
                }`}>
                  {i + 1} tk → {r}M
                </span>
              ))}
            </div>
          </div>
        )}

        {isAction && (
          <div className="w-full rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5 text-center">
            <p className="text-xs text-white/85 leading-relaxed">{ACTION_META[card.action].detail}</p>
          </div>
        )}

        <div className="deal-sheet-actions">
          {isMoney
            ? <button type="button" className="deal-sheet-btn deal-sheet-bank" onClick={() => play(true)}><Coins size={18}/> Pane panka · {card.value}M</button>
            : <>
              <button type="button" className="deal-sheet-btn deal-sheet-play" onClick={() => play(false)}><Landmark size={18}/> {isAction ? 'Mängi tegevus' : 'Pane lauale'}</button>
              {isAction && <button type="button" className="deal-sheet-btn deal-sheet-bank" onClick={() => play(true)}><Coins size={18}/> Pane panka · {card.value}M</button>}
            </>}
          <button type="button" className="deal-sheet-btn deal-sheet-cancel" onClick={() => setOpen(false)}>Tühista</button>
        </div>
      </div>
    </div>, document.body)}
  </div>
}
