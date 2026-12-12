import { CATEGORIES } from '../data/categories'
import { auraStore, selectCategory, setHovered, useAura } from '../store/useAuraStore'

/** Plain buttons for every shop: keyboard, screen-reader and touch access to the 3D marketplace. */
export default function CategoryNav() {
  const selected = useAura((s) => s.selected)

  return (
    <ul className="flex flex-wrap gap-2" aria-label="Booking categories">
      {CATEGORIES.map((c) => {
        const leave = () => {
          if (auraStore.get().hovered === c.id) setHovered(null)
        }
        return (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => selectCategory(c.id)}
              onMouseEnter={() => setHovered(c.id)}
              onMouseLeave={leave}
              onFocus={() => setHovered(c.id)}
              onBlur={leave}
              aria-pressed={selected === c.id}
              className="flex items-center gap-2 rounded-full border border-ivory/15 bg-umber/55 px-3.5 py-2 text-[15px] text-ivory/90 backdrop-blur-md transition hover:border-gold/60 hover:text-ivory aria-pressed:border-gold"
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} aria-hidden="true" />
              {c.name}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
