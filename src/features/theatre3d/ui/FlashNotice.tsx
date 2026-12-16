import { useEffect, useRef } from 'react'
import { useRuntime } from '../context'
import { useTheatreStore, useTheatre } from '../store/theatreStore'

/**
 * 4DX: a warning about strobe lights and lightning flashes before you go in, with the choice to
 * turn them off. Shown once per visit to the hall, after the intro (which carries the same
 * choice) or straight away when you switch to 4DX from the seat map. Not shown with reduced
 * motion, where the flashes are always off.
 */
export default function FlashNotice() {
  const store = useTheatreStore()
  // With reduced motion the flashes are always off, so there is nothing to warn about.
  const reduced = useRuntime().director.reduced
  const open = useTheatre((s) => s.ready && !s.intro && !s.flashNoticeSeen) && !reduced
  const keep = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (open) keep.current?.focus()
  }, [open])
  if (!open) return null
  const close = (flashesOn: boolean) => store.set({ flashNoticeSeen: true, flashesOn: flashesOn && store.get().flashesOn })
  return (
    <div className="t3-modal">
      <div className="glass" role="alertdialog" aria-modal="true" aria-labelledby="t3-flash-title" aria-describedby="t3-flash-text">
        <h2 id="t3-flash-title">Flashing lights in this hall</h2>
        <p id="t3-flash-text">4DX uses strobe lights and lightning flashes. If bright flashes bother you, turn them off. Everything else still works.</p>
        <div className="t3-acts" style={{ marginTop: 16 }}>
          <button type="button" className="b1" onClick={() => close(false)}>
            Turn flashes off
          </button>
          <button ref={keep} type="button" className="b2" onClick={() => close(true)}>
            Keep flashes on
          </button>
        </div>
      </div>
    </div>
  )
}
