import type { ReactNode } from 'react'

export function BlitzStage({
  children,
  final = false,
  className = '',
}: {
  children: ReactNode
  final?: boolean
  className?: string
}) {
  return (
    <div className={`blitz-stage ${final ? 'blitz-stage-final' : ''} ${className}`}>
      <div className="blitz-mesh" aria-hidden />
      <div className="relative z-10">{children}</div>
    </div>
  )
}

export function AnswerShape({ index, className = '' }: { index: number; className?: string }) {
  const c = 'w-5 h-5 ' + className
  if (index === 0) {
    return (
      <svg className={c} viewBox="0 0 24 24" aria-hidden>
        <polygon points="12,3 22,20 2,20" fill="currentColor" />
      </svg>
    )
  }
  if (index === 1) {
    return (
      <svg className={c} viewBox="0 0 24 24" aria-hidden>
        <polygon points="12,2 22,12 12,22 2,12" fill="currentColor" />
      </svg>
    )
  }
  if (index === 2) {
    return (
      <svg className={c} viewBox="0 0 24 24" aria-hidden>
        <circle cx="12" cy="12" r="9" fill="currentColor" />
      </svg>
    )
  }
  return (
    <svg className={c} viewBox="0 0 24 24" aria-hidden>
      <rect x="4" y="4" width="16" height="16" rx="2" fill="currentColor" />
    </svg>
  )
}

export const BLITZ_ANSWER_STYLE = [
  { bg: 'bg-[#c81e3a]', hover: 'hover:brightness-110', label: 'A', bar: 'bg-[#e23b56]' },
  { bg: 'bg-[#165ec0]', hover: 'hover:brightness-110', label: 'B', bar: 'bg-[#3b82f6]' },
  { bg: 'bg-[#b98207]', hover: 'hover:brightness-110', label: 'C', bar: 'bg-[#dfba58]' },
  { bg: 'bg-[#1e7a2a]', hover: 'hover:brightness-110', label: 'D', bar: 'bg-[#22c55e]' },
] as const
