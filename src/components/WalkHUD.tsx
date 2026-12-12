import { useEffect, type ReactNode } from 'react'
import { getNode } from '../navigation/graph'
import { backToOverview, enterCinema, step, turn, useAura } from '../store/useAuraStore'
import CategoryNav from './CategoryNav'
import MiniMap from './MiniMap'

const QUARTER = Math.PI / 4

function RoundButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-ivory/20 bg-umber/80 text-ivory backdrop-blur-md transition hover:border-gold hover:text-gold-bright disabled:opacity-40"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  )
}

/** Street-level controls: where you are, a minimap, step/turn buttons, the shop list and the way back up. */
export default function WalkHUD() {
  const mode = useAura((s) => s.mode)
  const phase = useAura((s) => s.phase)
  const atNode = useAura((s) => s.atNode)
  const open = mode === 'walk' && phase !== 'focused'
  const busy = phase !== 'idle'
  const place = atNode ? getNode(atNode).label ?? 'The bazaar' : 'The bazaar'

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (e.altKey || e.ctrlKey || e.metaKey || target.closest('input, textarea, select')) return
      const key = e.key.toLowerCase()
      if (key === 'arrowup' || key === 'w') step(1)
      else if (key === 'arrowdown' || key === 's') step(-1)
      else if (key === 'arrowleft' || key === 'a') turn(QUARTER)
      else if (key === 'arrowright' || key === 'd') turn(-QUARTER)
      else if (key === 'e') enterCinema()
      else if (key === 'escape') backToOverview()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div
      inert={!open}
      className={`pointer-events-none absolute inset-0 z-30 transition-opacity duration-500 ${open ? 'opacity-100' : 'opacity-0'}`}
    >
      {/* Map, top right under the navbar */}
      <div className="pointer-events-auto absolute right-3 top-20 h-32 w-32 overflow-hidden rounded-2xl border border-gold/35 bg-umber/75 p-1.5 shadow-xl backdrop-blur-md sm:right-6 sm:top-24 sm:h-48 sm:w-48">
        <MiniMap />
      </div>

      {/* Where you are and the shops, bottom left */}
      <div className="pointer-events-auto absolute bottom-[8.5rem] left-3 right-3 rounded-2xl bg-umber/75 px-4 py-3 backdrop-blur-md sm:bottom-6 sm:left-6 sm:right-auto sm:max-w-[30rem]">
        <p className="font-display text-2xl leading-tight text-ivory [text-shadow:0_2px_14px_var(--color-umber)] sm:text-3xl">{place}</p>
        <p className="mt-1 text-[15px] text-ivory [text-shadow:0_0_6px_var(--color-umber),0_1px_10px_var(--color-umber)]">
          Drag to look around. Click a shop or the street to walk there.
        </p>
        <div className="mt-3 max-sm:hidden">
          <CategoryNav />
        </div>
      </div>

      {/* Step and turn, bottom centre on phones, bottom right elsewhere */}
      <div className="pointer-events-auto absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-2 sm:left-auto sm:right-6 sm:translate-x-0">
        <RoundButton label="Turn left" onClick={() => turn(QUARTER)} disabled={busy}>
          <path d="M9 14L4 9l5-5" />
          <path d="M4 9h10a6 6 0 010 12h-2" />
        </RoundButton>
        <div className="flex flex-col gap-2">
          <RoundButton label="Walk forward" onClick={() => step(1)} disabled={busy}>
            <path d="M12 19V5M5 12l7-7 7 7" />
          </RoundButton>
          <RoundButton label="Walk back" onClick={() => step(-1)} disabled={busy}>
            <path d="M12 5v14M19 12l-7 7-7-7" />
          </RoundButton>
        </div>
        <RoundButton label="Turn right" onClick={() => turn(-QUARTER)} disabled={busy}>
          <path d="M15 14l5-5-5-5" />
          <path d="M20 9H10a6 6 0 000 12h2" />
        </RoundButton>
        <button
          type="button"
          onClick={backToOverview}
          className="ml-2 shrink-0 whitespace-nowrap rounded-full border border-gold/50 bg-umber/75 px-4 py-2.5 text-[15px] font-semibold text-ivory backdrop-blur-md transition hover:border-gold hover:text-gold-bright"
        >
          View from above
        </button>
      </div>
    </div>
  )
}
