import { CATEGORIES, isBookable, type Category } from '../data/categories'
import { auraStore, selectCategory, setHovered, useAura } from '../store/useAuraStore'
import CategoryIcon from './CategoryIcon'

/** Points the shop out in the 3D city while its button is hovered or focused. */
const pointOut = (c: Category) => {
  const enter = () => setHovered(c.id)
  const leave = () => {
    if (auraStore.get().hovered === c.id) setHovered(null)
  }
  return { onMouseEnter: enter, onMouseLeave: leave, onFocus: enter, onBlur: leave, onClick: () => selectCategory(c.id) }
}

/** The way to all six shops for keyboards, screen readers and touch. `bar` is the homepage's row; otherwise small icons. */
export default function CategoryNav({ bar = false }: { bar?: boolean }) {
  const selected = useAura((s) => s.selected)

  if (!bar)
    return (
      <ul className="flex gap-1.5" aria-label="Walk to a shop">
        {CATEGORIES.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              {...pointOut(c)}
              aria-pressed={selected === c.id}
              aria-label={c.name}
              title={c.name}
              className="grid h-11 w-11 place-items-center rounded-xl border border-ivory/15 bg-umber/70 text-ivory transition hover:border-[var(--glow)] aria-pressed:border-[var(--glow)] aria-pressed:bg-[var(--glow)] aria-pressed:text-[#0b1226]"
              style={{ '--glow': c.glow } as React.CSSProperties}
            >
              <CategoryIcon id={c.id} className="h-[22px] w-[22px]" />
            </button>
          </li>
        ))}
      </ul>
    )

  return (
    <ul aria-label="Booking categories" className="grid grid-cols-3 overflow-hidden rounded-2xl border border-ivory/15 bg-umber/75 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.6)] backdrop-blur-xl md:landscape:grid-cols-6">
      {CATEGORIES.map((c) => (
        <li key={c.id} className="border-ivory/10 max-md:[&:nth-child(n+4)]:border-t md:portrait:[&:nth-child(n+4)]:border-t [&:not(:nth-child(3n+1))]:border-l md:landscape:[&:not(:first-child)]:border-l">
          <button
            type="button"
            {...pointOut(c)}
            aria-pressed={selected === c.id}
            className="group relative flex h-full w-full flex-col items-start gap-2 p-3 text-left squat:gap-1.5 squat:py-2.5 transition-colors hover:bg-ivory/8 focus-visible:-outline-offset-4 sm:flex-row sm:items-center sm:gap-3 sm:px-4 sm:py-4"
            style={{ '--glow': c.glow } as React.CSSProperties}
          >
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-[var(--glow)] transition-transform duration-300 group-hover:scale-x-100 group-focus-visible:scale-x-100" />
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--glow)] text-[#0b1226] squat:h-8 squat:w-8 sm:h-10 sm:w-10">
              <CategoryIcon id={c.id} className="h-[22px] w-[22px]" />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-[15px] font-semibold leading-tight text-ivory xl:text-base">{c.short}</span>
              <span className="mt-0.5 block text-[13px] text-ivory/75">{isBookable(c.id) ? 'Open now' : 'Coming soon'}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
