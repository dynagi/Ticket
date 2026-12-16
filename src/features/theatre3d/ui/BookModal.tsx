import { useEffect, useRef, type KeyboardEvent } from 'react'
import { useRuntime } from '../context'
import { useTheatre } from '../store/theatreStore'
import type { TheatreMovie, TheatreShow } from '../types'
import { formatOf, showWhen } from './format'

/** Confirms the seat before it goes on to booking. No payment happens here. */
export default function BookModal({ movie, show }: { movie: TheatreMovie; show: TheatreShow }) {
  const { director } = useRuntime()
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
  const t = director.layout.tiers[s.tier]

  // Keep Tab inside the box while it is open.
  const trap = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return
    const items = [ok.current, no.current].filter((x): x is HTMLButtonElement => Boolean(x))
    const i = items.indexOf(document.activeElement as HTMLButtonElement)
    e.preventDefault()
    items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus()
  }

  return (
    <div className="t3-modal" onKeyDown={trap} onClick={(e) => e.target === e.currentTarget && director.closeBook()}>
      <div className="glass" role="dialog" aria-modal="true" aria-labelledby="t3-book-title">
        <h2 id="t3-book-title">Confirm your seat</h2>
        <div>
          <div className="t3-rowx">
            <span>Movie</span>
            <b>
              {movie.title} · {formatOf(show)}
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
          {done && (
            <p className="t3-held" role="status">
              {s.id} is saved for this booking. Payment isn’t connected yet, so nothing has been charged.
            </p>
          )}
        </div>
        <div className="t3-acts" style={{ marginTop: 16 }}>
          {!done && (
            <button ref={ok} type="button" className="b1" onClick={() => director.hold()}>
              Hold this seat
            </button>
          )}
          <button ref={no} type="button" className="b2" onClick={() => director.closeBook()}>
            {done ? 'Back to my seat' : 'Not yet'}
          </button>
        </div>
      </div>
    </div>
  )
}
