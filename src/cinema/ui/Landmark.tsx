import type { Landmark as Kind } from '../../data/cinema/types'
import { SHAPES, WINDOWS } from '../landmarks'

/** A city's landmark in front of a row of rooftops. Decorative. */
export default function Landmark({ kind, active = false, className = '' }: { kind: Kind; active?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMax meet" aria-hidden="true" className={className}>
      <circle cx="92" cy="22" r="11" fill="var(--color-sun)" />
      <path d="M0 80V58h9V48h8v12h8V42h9v20h9V50h8v12h10V40h9v20h8V52h9v10h8V46h9v14h8V54h8v26z" fill="#cfc0ff" />
      <path d={SHAPES[kind]} fill={active ? 'var(--color-grape-dark)' : 'var(--color-grape)'} fillRule="evenodd" />
      {WINDOWS[kind] && <path d={WINDOWS[kind]} fill="#cfc0ff" />}
    </svg>
  )
}
