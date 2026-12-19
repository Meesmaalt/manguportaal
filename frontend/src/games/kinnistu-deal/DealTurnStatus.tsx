import { useEffect, useState } from 'react'
import type { KinnistuDealState } from './types'

export default function DealTurnStatus({ state }: { state: KinnistuDealState }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    setNow(Date.now())
    if (state.turnEndAt == null) return
    const id = setInterval(() => setNow(Date.now()), 120)
    return () => clearInterval(id)
  }, [state.turnEndAt])

  if (state.phase === 'discard_hand') {
    const excess = Math.max(0, (state.players[state.current]?.hand.length ?? 0) - 7)
    return (
      <div className="deal-turn-status tabular-nums" role="status">
        <strong>{state.players[state.current]?.name}</strong> valib {excess} üleliigset kaarti (käes võib olla max 7).
      </div>
    )
  }

  if (state.phase !== 'turn' || state.turnEndAt == null) return null
  const seconds = Math.max(0, Math.ceil((state.turnEndAt - now) / 1000))
  const nextName = state.players[(state.current + 1) % state.players.length]?.name

  return (
    <div className="deal-turn-status deal-countdown tabular-nums" role="status">
      <span
        className="deal-countdown-dial"
        style={{ '--countdown': Math.max(0, Math.min(1, (state.turnEndAt - now) / 5000)) } as React.CSSProperties}
      >
        {seconds}
      </span>
      <div className="text-left">
        <strong>Käik lõpeb {seconds} s pärast</strong>
        <small>Kõik 3 käiku tehtud · järgmine: {nextName}</small>
      </div>
    </div>
  )
}
