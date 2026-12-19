import { useEffect, useRef } from 'react'
import { navigateTo } from '../app/navigator'
import { getCategory } from '../data/categories'
import { closeCategory, useAura } from '../store/useAuraStore'

/** Placeholder "inside the shop" panel shown once the camera arrives. */
export default function CategoryModal() {
  const phase = useAura((s) => s.phase)
  const selected = useAura((s) => s.selected)
  const open = phase === 'focused' && selected !== null
  const category = selected ? getCategory(selected) : null
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    panel.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCategory()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!category) return null

  // The airport and the station are built; the other shops are still a preview.
  const open3D = category.id === 'flights' || category.id === 'trains'
  const walkIn =
    category.id === 'trains'
      ? { to: '/trains', label: 'Walk into CSMT station', how: 'Walk into Mumbai CSMT: pick a train at the windows of the Star Chamber under the dome, grab a chai, pay by UPI, find your platform on the board, walk the platform to your coach and choose your berth inside it.' }
      : { to: '/flights', label: 'Walk into the terminal', how: 'Walk the terminal counter by counter: choose the route on the lit map, weigh your bag, take food off the counter, turn over a coupon, tap your card, then ride the bus out to the aircraft and pick your seat on board.' }

  return (
    <aside
      role="dialog"
      aria-labelledby="category-title"
      inert={!open}
      className={`fixed inset-x-3 bottom-3 z-40 transition duration-500 ease-out md:inset-x-auto md:right-8 md:bottom-auto md:top-1/2 md:w-[25rem] md:-translate-y-1/2 lg:right-14 ${
        open ? 'translate-y-0 opacity-100 md:translate-x-0' : 'pointer-events-none translate-y-6 opacity-0 md:translate-x-10'
      }`}
    >
      <div
        ref={panel}
        tabIndex={-1}
        className="relative max-h-[70dvh] overflow-y-auto rounded-3xl border border-gold/35 bg-umber/90 p-6 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.5)] outline-none backdrop-blur-xl md:max-h-none md:p-8"
      >
        <div className="absolute inset-x-0 top-0 h-1 rounded-t-3xl" style={{ backgroundColor: category.glow }} />
        <button
          type="button"
          onClick={closeCategory}
          aria-label="Close and step back out to the street"
          className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-ivory/70 transition hover:bg-ivory/10 hover:text-ivory"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>

        <p className="text-sm font-semibold text-gold">{open3D ? 'Open now' : 'Coming soon'}</p>
        <h2 id="category-title" className="mt-1 font-display text-3xl font-bold leading-tight text-ivory">
          {category.name}
        </h2>
        <p className="mt-1 text-[15px] text-gold-bright">Inside {category.shopName}</p>
        <p className="mt-3 text-[17px] leading-relaxed text-ivory/80">{category.blurb}</p>

        <ol className="mt-6 space-y-3">
          {category.steps.map((step, i) => (
            <li key={step} className="flex items-center gap-3 text-ivory/90">
              <span
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full border text-sm font-semibold"
                style={{ borderColor: category.glow }}
              >
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>

        {open3D ? (
          <p className="mt-6 rounded-xl bg-ivory/5 px-4 py-3 text-sm leading-relaxed text-ivory/70">
            {walkIn.how}
          </p>
        ) : (
          <p className="mt-6 rounded-xl bg-ivory/5 px-4 py-3 text-sm leading-relaxed text-ivory/70">
            {category.name} booking isn’t open yet. This preview shows how it will work.
          </p>
        )}

        {open3D && (
          <button
            type="button"
            onClick={() => {
              closeCategory()
              navigateTo(walkIn.to)
            }}
            className="mt-6 w-full rounded-full bg-ivory px-5 py-3 font-semibold text-umber transition hover:bg-gold-bright"
          >
            {walkIn.label}
          </button>
        )}

        <button
          type="button"
          onClick={closeCategory}
          className="mt-3 w-full rounded-full border border-ivory/25 px-5 py-3 font-semibold text-ivory transition hover:border-gold hover:text-gold-bright"
        >
          Back to the street
        </button>
      </div>
    </aside>
  )
}
