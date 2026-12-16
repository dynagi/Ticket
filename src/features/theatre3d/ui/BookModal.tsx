import { useEffect, useRef, type KeyboardEvent } from 'react'
import { useRuntime } from '../context'
import { useTheatre } from '../store/theatreStore'
import type { TheatreMovie, TheatreShow } from '../types'
import { FORMATS } from '../config/formats'
import { showWhen } from './format'

/** “an IMAX hall”, “a 4DX hall”. */
const article = (label: string) => (/^[AEIOU]/.test(label) ? 'an' : 'a')

/**
 * Confirms the seat before it goes on to booking. No payment happens here. In a preview of
 * another format's hall it explains that this show plays in a different hall instead, and
 * offers that hall or the other showtimes: it never books a seat in the wrong hall.
 */
export default function BookModal({ movie, show, onExit }: { movie: TheatreMovie; show: TheatreShow; onExit: () => void }) {
  const { director, showFormat, switchFormat } = useRuntime()
  const open = useTheatre((s) => s.bookOpen)
  const selected = useTheatre((s) => s.selected)
  const held = useTheatre((s) => s.held)
  const ok = useRef<HTMLButtonElement>(null)
  const no = useRef<HTMLButtonElement>(null)
  const done = open && held === selected

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    ;(done ? no : ok).current?.focus()
    return () => {
      // Back to the Book button, or whatever opened the box.
      ;(document.querySelector<HTMLElement>('.t3 [data-book]') ?? opener)?.focus()
    }
  }, [open, done])

  if (!open) return null
  const s = director.hall.seats[selected]
  if (!s) return null
  const t = director.hall.tiers[s.tier]
  const cfg = director.cfg
  const preview = cfg.key !== showFormat

  // Keep Tab inside the box while it is open.
  const trap = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button'))
    const i = items.indexOf(document.activeElement as HTMLButtonElement)
    e.preventDefault()
    items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus()
  }

  return (
    <div className="t3-modal" onKeyDown={trap} onClick={(e) => e.target === e.currentTarget && director.closeBook()}>
      <div className="glass" role="dialog" aria-modal="true" aria-labelledby="t3-book-title">
        <h2 id="t3-book-title">{preview ? `This show isn’t in ${cfg.label}` : 'Confirm your seat'}</h2>
        <div>
          <div className="t3-rowx">
            <span>Movie</span>
            <b>
              {movie.title} · {FORMATS[showFormat].label}
            </b>
          </div>
          <div className="t3-rowx">
            <span>Show</span>
            <b>
              {showWhen(show.startsAt)} · {show.auditorium}
            </b>
          </div>
          <div className="t3-rowx">
            <span>Seat</span>
            <b>
              {s.id} · {t.name}
            </b>
          </div>
          <div className="t3-rowx">
            <span>Price</span>
            <b>₹{director.seatPrice(s)}</b>
          </div>
          {preview && (
            <p className="t3-held" role="status">
              You’re looking round {article(cfg.label)} {cfg.label} hall, but this show plays in {FORMATS[showFormat].label}. Open the {FORMATS[showFormat].label} hall to pick
              your seat, or choose {article(cfg.label)} {cfg.label} show from the showtimes.
            </p>
          )}
          {done && (
            <p className="t3-held" role="status">
              {s.id} is saved for this booking. Payment isn’t connected yet, so nothing has been charged.
            </p>
          )}
        </div>
        <div className="t3-acts" style={{ marginTop: 16 }}>
          {preview ? (
            <>
              <button ref={ok} type="button" className="b1" onClick={() => switchFormat(showFormat, true)}>
                Open the {FORMATS[showFormat].label} hall
              </button>
              <button type="button" className="b2" onClick={onExit}>
                See showtimes
              </button>
            </>
          ) : (
            !done && (
              <button ref={ok} type="button" className="b1" onClick={() => director.hold()}>
                Hold this seat
              </button>
            )
          )}
          <button ref={no} type="button" className="b2" onClick={() => director.closeBook()}>
            {done ? 'Back to my seat' : 'Not yet'}
          </button>
        </div>
      </div>
    </div>
  )
}
