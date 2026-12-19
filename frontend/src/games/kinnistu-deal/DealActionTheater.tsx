import { useEffect, useRef, useState } from 'react'
import type { DealEventAnimation } from './types'
import { playFx } from '@/lib/audio'

/** Non-blocking announcement; cards travel across the table. Never replays stale events on reload. */
export default function DealActionTheater({ event, compact = false }: { event?: DealEventAnimation | null; compact?: boolean }) {
  const [visible, setVisible] = useState(false)
  const mountedAtRef = useRef(Date.now())
  const lastIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (!event?.id || lastIdRef.current === event.id) return
    lastIdRef.current = event.id
    if (event.timestamp < mountedAtRef.current - 500 || Date.now() - event.timestamp > 6000) return
    setVisible(true)
    const effect =
      event.kind === 'just_say_no' ? 'deal_shield' :
      event.kind === 'deal_breaker' ? 'deal_breaker' :
      event.kind === 'sly_deal' || event.kind === 'forced_deal' ? 'deal_steal' :
      event.kind === 'house_built' || event.kind === 'hotel_built' ? 'deal_build' :
      event.kind === 'money_bank' ? 'deal_coins' :
      event.kind === 'pay_completed' ? 'deal_cash' : 'deal_card'
    playFx(effect)
    const id = setTimeout(() => setVisible(false), compact ? 1900 : 2600)
    return () => clearTimeout(id)
  }, [event?.id, event?.timestamp, event?.kind, compact])

  if (!visible || !event) return null
  return (
    <div className="deal-action-toast tabular-nums" role="status">
      <strong>{event.actorName}</strong>
      <span>{event.message}</span>
      {event.targetName && <small>→ {event.targetName}</small>}
      {event.amount != null && <b className="text-emerald-300 font-black ml-1">{event.amount}M</b>}
    </div>
  )
}
