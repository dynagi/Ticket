// The plain seat map: the same hall, rows and sold seats as the 3D theatre (in the show's own
// format: 2D, 3D, IMAX, 4DX or Dolby Atmos), drawn flat. Shown
// in the simple view, where WebGL isn't available, and when you choose "Skip 3D".

import { Armchair, Box } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { auditoriumOf, hallPrices, saveChosenSeat } from '../../data/cinema/hallSeats'
import { formatConfig, formatKeyOf } from '../../features/theatre3d/config/formats'
import { buildHall, type Seat } from '../../features/theatre3d/lib/buildLayout'
import { seatMetrics, verdict } from '../../features/theatre3d/lib/seatMetrics'
import { use3D, useBack } from '../nav'
import { useBookedSeats, useShow } from '../queries'
import { btn, clock, NotHere, Page, Skeleton } from '../ui/kit'

export default function Seats() {
  const { city = '', movieId = '', showId = '' } = useParams()
  const [, setParams] = useSearchParams()
  const { data, isPending } = useShow(city, movieId, showId)
  const booked = useBookedSeats(city, movieId, showId)
  const back = useBack()
  const can3D = use3D()
  const [pick, setPick] = useState<number>(-1)
  const [held, setHeld] = useState<string | null>(null)
  const format = formatKeyOf(data?.show.format)
  const hall = useMemo(() => (booked.data ? buildHall(formatConfig(format), new Set(booked.data)) : null), [booked.data, format])

  if (isPending || booked.isPending)
    return (
      <Page>
        <Skeleton className="mx-auto h-96 max-w-3xl" />
      </Page>
    )
  const started = data && new Date(data.show.start) < new Date()
  if (!data || !hall || started || data.show.availability === 'soldout')
    return (
      <NotHere title={started ? 'This show has started' : data?.show.availability === 'soldout' ? 'This show is sold out' : 'This show isn’t available'}>
        <p>Pick another time to carry on.</p>
        <Link to={`/cinema/${city}/movie/${movieId}/theatres`} className={`${btn.primary} mt-5`}>
          See showtimes
        </Link>
      </NotHere>
    )

  const { movie, theatre, show } = data
  const prices = hallPrices(show.price, format)
  const seat: Seat | undefined = hall.seats[pick]
  const L = hall.cfg
  const tiers = hall.tiers
  const choose = (s: Seat) => {
    if (s.booked) return
    setPick(s.index)
    setHeld(null)
  }
  const hold = () => {
    if (!seat) return
    saveChosenSeat({ showId, id: seat.id, tier: seat.tier, price: prices[seat.tier] })
    setHeld(seat.id)
  }

  return (
    <div className="flex-1 bg-gradient-to-b from-lav to-white">
      <Page>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-muted">
              {theatre.name} · {auditoriumOf(show.id)} · {new Date(show.start).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}, {clock(show.start)}
            </p>
            <h1 className="mt-1 font-sora text-3xl font-extrabold sm:text-4xl">
              {movie.title} · {show.format}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {can3D && (
              <button type="button" className={btn.light} onClick={() => setParams({}, { replace: true })}>
                <Box className="h-4 w-4" aria-hidden="true" />
                Walk into the 3D theatre
              </button>
            )}
            <button type="button" className={btn.light} onClick={back}>
              Pick another show
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section aria-label="Seat map" className="overflow-x-auto rounded-[28px] border border-lav-2 bg-paper p-4 shadow-soft sm:p-6">
            <div className="mx-auto mb-1 h-2 max-w-md rounded-b-[100%] bg-grape/70" aria-hidden="true" />
            <p className="mb-4 text-center text-xs text-muted">Screen this way</p>
            <div className="mx-auto grid w-max gap-1.5">
              {hall.rows.map((r) => (
                <div key={r.letter} className="flex items-center gap-1">
                  <span className="w-5 shrink-0 text-center text-[11px] font-bold text-muted" aria-hidden="true">
                    {r.letter}
                  </span>
                  {hall.seats.slice(r.first, r.last + 1).map((s, k, list) => {
                    const t = tiers[s.tier]
                    const on = s.index === pick
                    return (
                      <span key={s.id} className={`flex ${k > 0 && list[k - 1].block !== s.block ? 'ml-4' : ''}`}>
                        <button
                          type="button"
                          disabled={s.booked}
                          aria-pressed={on}
                          aria-label={`Seat ${s.id}, ${t.name}, ₹${prices[s.tier]}${s.booked ? ', booked' : ''}`}
                          onClick={() => choose(s)}
                          style={s.booked || on ? undefined : { background: t.colour }}
                          className={`h-6 rounded-[6px] text-[9px] font-bold transition ${t.recliner ? 'w-10' : 'w-6'} ${
                            s.booked ? 'cursor-not-allowed bg-navy/20 text-transparent' : on ? 'bg-sun text-navy ring-2 ring-navy' : 'text-white/85 hover:ring-2 hover:ring-navy'
                          }`}
                        >
                          {s.number}
                        </button>
                      </span>
                    )
                  })}
                  <span className="w-5 shrink-0 text-center text-[11px] font-bold text-muted" aria-hidden="true">
                    {r.letter}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap justify-center gap-4 text-sm text-muted">
              {L.tiers.map((t) => (
                <span key={t.key} className="flex items-center gap-1.5">
                  <i className="inline-block h-3 w-3 rounded" style={{ background: t.colour }} />
                  {t.name} ₹{prices[t.key]}
                </span>
              ))}
              <span className="flex items-center gap-1.5">
                <i className="inline-block h-3 w-3 rounded bg-navy/20" />
                Booked
              </span>
              <span className="flex items-center gap-1.5">
                <i className="inline-block h-3 w-3 rounded bg-sun" />
                Yours
              </span>
            </div>
          </section>

          <aside className="h-fit rounded-[28px] border border-lav-2 bg-paper p-6 shadow-soft" aria-live="polite">
            {seat ? (
              <>
                <p className="text-muted">Your seat</p>
                <p className="font-sora text-3xl font-extrabold">{seat.id}</p>
                <p className="mt-1 font-semibold">
                  {tiers[seat.tier].name} · ₹{prices[seat.tier]}
                </p>
                <p className="mt-2 text-sm text-grape-dark">{verdict(seatMetrics(hall, seat).score)}</p>
                {held === seat.id ? (
                  <p className="mt-4 rounded-2xl bg-lav p-3 text-sm font-semibold text-grape-dark" role="status">
                    {seat.id} is saved for this booking. Payment isn’t connected yet, so nothing has been charged.
                  </p>
                ) : (
                  <button type="button" className={`${btn.primary} mt-5 w-full`} onClick={hold}>
                    Book {seat.id} · ₹{prices[seat.tier]}
                  </button>
                )}
              </>
            ) : (
              <div className="text-center">
                <Armchair className="mx-auto h-10 w-10 text-grape" aria-hidden="true" />
                <p className="mt-2 font-semibold">Pick a free seat on the map</p>
                <p className="mt-1 text-sm text-muted">{L.label} hall. Rows climb away from the screen{L.tiers.some((t) => t.recliner) ? '; the recliners are at the back' : ''}.</p>
              </div>
            )}
          </aside>
        </div>
      </Page>
    </div>
  )
}
