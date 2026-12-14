// Choosing seats inside the hall: the panel over the 3D auditorium. The room itself is the seat
// map — click a seat in it, or use the rows here — and you can sit in a seat to see the screen
// from it before you decide.

import { Armchair, Check, Eye, Sparkles, Ticket, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { allSeats, bestSeats, seatPlan, type Seat, type SeatClass } from '../../data/cinema/seats'
import { useBack } from '../nav'
import { useShow } from '../queries'
import { booking, chosenSeats, MOST_SEATS, useBooking } from '../world/booking'
import { stage } from '../world/stage'
import { seatQuality } from '../world/auditorium'
import { glass } from '../ui/float'
import { btn, clock, NotHere, plural } from '../ui/kit'

const COLOUR: Record<SeatClass, string> = { classic: 'bg-[#4b3a8f]', prime: 'bg-[#6c3bff]', recliner: 'bg-[#b8559f]' }

/** Seats laid out as the hall has them, for choosing without a mouse in the room. */
function Rows({ onPick }: { onPick: (seat: Seat) => void }) {
  const plan = useBooking((s) => s.plan)
  const chosen = useBooking((s) => s.chosen)
  const sitting = useBooking((s) => s.sitting)
  if (!plan) return null
  const picked = new Set(chosen)
  return (
    <div className="mt-3 grid gap-1.5">
      {plan.rows.map((row) => (
        <div key={row.name} className="flex items-center gap-1.5">
          <span className="w-4 shrink-0 text-center text-[11px] font-bold text-muted">{row.name}</span>
          <div className="flex flex-1 flex-wrap gap-1">
            {row.seats.map((seat) => {
              const on = picked.has(seat.id)
              return (
                <button
                  key={seat.id}
                  type="button"
                  disabled={seat.taken}
                  aria-pressed={on}
                  aria-label={`Seat ${seat.id}, ${seat.kind}, ₹${seat.price}${seat.taken ? ', taken' : ''}`}
                  onClick={() => onPick(seat)}
                  onMouseEnter={() => booking.set({ over: seat.taken ? null : seat.id })}
                  onMouseLeave={() => booking.set({ over: null })}
                  className={`h-5 w-5 rounded-[5px] text-[9px] font-bold transition ${
                    seat.taken
                      ? 'cursor-not-allowed bg-navy/25 text-transparent'
                      : on
                        ? 'bg-sun text-navy'
                        : `${COLOUR[seat.kind]} text-white/80 hover:ring-2 hover:ring-aqua`
                  } ${sitting === seat.id ? 'ring-2 ring-aqua' : ''}`}
                >
                  {seat.number}
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <p className="mt-1 text-center text-[11px] text-muted">All eyes this way — the screen is at the top</p>
    </div>
  )
}

export default function Seats3D() {
  const { city = '', movieId = '', showId = '' } = useParams()
  const { data, isPending } = useShow(city, movieId, showId)
  const back = useBack()
  const [showRows, setShowRows] = useState(false)
  const chosen = useBooking((s) => s.chosen)
  const plan = useBooking((s) => s.plan)
  const sitting = useBooking((s) => s.sitting)
  const booked = useBooking((s) => s.booked)

  // One seat plan per show, held in the store so the hall and this panel share it.
  const made = useMemo(() => (data ? seatPlan(data.show) : null), [data])
  useEffect(() => {
    if (made && data) booking.open(data.show.id, made)
  }, [made, data])
  // The hall's screen plays this film's trailer.
  useEffect(() => {
    if (data) stage.set({ movie: data.movie })
  }, [data])
  useEffect(() => () => booking.set({ plan: null, chosen: [], sitting: null }), [])

  // Something must always be on screen: a blank panel over a dark hall reads as a broken page.
  if (isPending)
    return (
      <main className="absolute inset-0 flex flex-col justify-end px-3 pb-3 pt-20 sm:px-8 lg:justify-start lg:pt-21">
        <div className={`${glass} pointer-events-auto w-full p-5 lg:w-[27rem]`}>
          <p className="font-sora font-bold">Finding your seats…</p>
        </div>
      </main>
    )
  const started = data && new Date(data.show.start) < new Date()
  if (!data || started || data.show.availability === 'soldout')
    return (
      <main className="absolute inset-0 grid place-items-center px-4">
        <div className={`${glass} pointer-events-auto max-w-md p-6 text-center`}>
          <NotHere title={started ? 'This show has started' : 'This show isn’t available'}>
            <p>Pick another time to carry on.</p>
            <Link to={`/cinema/${city}/movie/${movieId}/theatres`} className={`${btn.primary} mt-5`}>
              See showtimes
            </Link>
          </NotHere>
        </div>
      </main>
    )

  const { movie, theatre, show } = data
  const { seats, total } = chosenSeats(plan, chosen)
  const seat = sitting && plan ? allSeats(plan).find((s) => s.id === sitting) : null
  const quality = seat && plan ? seatQuality(plan, seat) : 0

  if (booked)
    return (
      <main className="absolute inset-0 grid place-items-center px-4">
        <div className={`${glass} pointer-events-auto w-full max-w-md p-7 text-center`}>
          <Check className="mx-auto h-12 w-12 rounded-full bg-aqua/20 p-2.5 text-aqua" aria-hidden="true" />
          <h1 className="mt-4 font-sora text-2xl font-extrabold">{plural(seats.length, 'seat')} booked</h1>
          <p className="mt-2 text-muted">
            {movie.title} · {theatre.name} · {clock(show.start)}
          </p>
          <p className="mt-4 font-sora text-lg font-bold">{seats.map((s) => s.id).join(', ')}</p>
          <p className="mt-1 text-muted">₹{total} paid — a demo booking, no money changed hands</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => booking.set({ booked: false })} className={btn.light}>
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              Back to the hall
            </button>
            <Link to={`/cinema/${city}/movies`} className={btn.primary}>
              Book another film
            </Link>
          </div>
        </div>
      </main>
    )

  return (
    <main className="absolute inset-0 flex flex-col justify-end px-3 pb-3 pt-20 sm:px-8 lg:justify-start lg:pt-21">
      <div className={`${glass} pointer-events-auto flex max-h-[62dvh] w-full flex-col overflow-hidden lg:max-h-[calc(100dvh-7.5rem)] lg:w-[27rem]`}>
        <div className="border-b border-lav-2 px-5 pb-3 pt-4">
          <h1 className="font-sora text-xl font-extrabold leading-tight">{movie.title}</h1>
          <p className="text-[15px] text-muted">
            {theatre.name} · {clock(show.start)} · {show.format}
          </p>
          <p className="mt-0.5 text-[13px] text-muted">
            {plan ? `${plan.free} of ${plan.total} seats free` : ''} · Click a seat in the hall to choose it
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => plan && booking.choose(bestSeats(plan, Math.max(1, chosen.length || 2), (st) => seatQuality(plan, st)))} className={`${btn.light} px-4!`}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Best seats for {plural(Math.max(1, chosen.length || 2), 'us')}
            </button>
            {seats.length > 0 && (
              <button type="button" onClick={() => booking.clear()} className={`${btn.light} px-4!`}>
                Clear
              </button>
            )}
          </div>

          {/* Sit in a seat and look at the screen from it. */}
          <div className="mt-4 rounded-[20px] border border-lav-2 p-3.5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-sora font-bold">{seat ? `Sitting in ${seat.id}` : 'The whole hall'}</h2>
              <button
                type="button"
                onClick={() => booking.set({ sitting: seat ? null : (chosen[0] ?? null) })}
                disabled={!seat && !chosen.length}
                className={`${btn.light} px-3! py-1.5! text-sm disabled:opacity-40`}
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                {seat ? 'See the hall' : 'Sit in my seat'}
              </button>
            </div>
            {seat ? (
              <>
                <p className="mt-1.5 text-sm text-muted">
                  Row {seat.row}, seat {seat.number} · {seat.kind} · ₹{seat.price}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-lav-2">
                    <div className="h-full rounded-full bg-aqua" style={{ width: `${Math.round(quality * 100)}%` }} />
                  </div>
                  <span className="text-sm font-semibold">{quality > 0.78 ? 'Great view' : quality > 0.5 ? 'Good view' : 'Close to the screen'}</span>
                </div>
              </>
            ) : (
              <p className="mt-1.5 text-sm text-muted">Choose a seat, then sit in it to see the screen from there.</p>
            )}
          </div>

          {/* What each class costs. */}
          <ul className="mt-4 grid gap-1.5">
            {plan?.classes.map((c) => (
              <li key={c.kind} className="flex items-center gap-2.5 text-sm">
                <span className={`h-3.5 w-3.5 rounded-[4px] ${COLOUR[c.kind]}`} aria-hidden="true" />
                <span className="font-semibold">{c.label}</span>
                <span className="text-muted">{c.note}</span>
                <span className="ml-auto font-semibold">₹{c.price}</span>
              </li>
            ))}
            <li className="flex items-center gap-2.5 text-sm">
              <span className="h-3.5 w-3.5 rounded-[4px] bg-navy/25" aria-hidden="true" />
              <span className="text-muted">Taken</span>
              <span className="ml-auto h-3.5 w-3.5 rounded-[4px] bg-sun" aria-hidden="true" />
              <span className="text-muted">Yours</span>
            </li>
          </ul>

          <button type="button" onClick={() => setShowRows((v) => !v)} className="mt-4 min-h-11 font-semibold text-grape-dark underline decoration-2 underline-offset-4">
            {showRows ? 'Hide the seat list' : 'Choose from a list instead'}
          </button>
          {showRows && <Rows onPick={(s) => booking.toggle(s)} />}

          <button type="button" onClick={back} className={`${btn.light} mt-5`}>
            Pick another show
          </button>
        </div>

        {/* What you have chosen, and paying for it. */}
        <div className="border-t border-lav-2 px-5 py-3.5">
          {seats.length ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-sora font-bold leading-snug">{seats.map((s) => s.id).join(', ')}</p>
                  <p className="text-sm text-muted">
                    {plural(seats.length, 'seat')}
                    {seats.length >= MOST_SEATS ? ' · that’s the most in one booking' : ''}
                  </p>
                </div>
                <p className="shrink-0 font-sora text-xl font-extrabold">₹{total}</p>
              </div>
              <button type="button" onClick={() => booking.set({ booked: true })} className={`${btn.primary} mt-3 w-full justify-center`}>
                <Ticket className="h-5 w-5" aria-hidden="true" />
                Book {plural(seats.length, 'seat')}
              </button>
            </>
          ) : (
            <p className="flex items-center gap-2 text-muted">
              <Armchair className="h-5 w-5 shrink-0 text-grape" aria-hidden="true" />
              Click the seats you want in the hall
            </p>
          )}
        </div>
      </div>
    </main>
  )
}
