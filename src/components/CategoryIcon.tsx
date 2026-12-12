import type { CategoryId } from '../data/categories'
import { ICONS } from './MiniMap'

export default function CategoryIcon({ id, className }: { id: CategoryId; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d={ICONS[id]} />
    </svg>
  )
}
