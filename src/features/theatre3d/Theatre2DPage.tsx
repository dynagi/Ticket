// The seat step with 3D on: loads the show and its sold seats, then opens the theatre. The
// theatre's code and the 3D engine download only when this page opens.

import { lazy, Suspense, useCallback } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { auditoriumOf, hallPrices, saveChosenSeat } from '../../data/cinema/hallSeats'
import { useBack } from '../../cinema/nav'
import { useBookedSeats, useShow } from '../../cinema/queries'
import Seats from '../../cinema/screens/Seats'
import type { ChosenSeat } from './camera/director'
import type { TheatreMovie, TheatreShow } from './types'
import LoaderShell from './ui/LoaderShell'

const Theatre2DExperience = lazy(() => import('./Theatre2DExperience'))

export default function Theatre2DPage() {
  const { city = '', movieId = '', showId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const show = useShow(city, movieId, showId)
  const booked = useBookedSeats(city, movieId, showId)
  const back = useBack()
  const use2D = useCallback(() => setParams({ view: '2d' }, { replace: true }), [setParams])
  const confirm = useCallback((seat: ChosenSeat) => saveChosenSeat({ showId, id: seat.id, tier: seat.tier, price: seat.price }), [showId])

  if (params.get('view') === '2d') return <Seats />
  if (show.isPending || booked.isPending) return <LoaderShell name="the theatre" />
  const data = show.data
  // Missing, started or sold-out shows: the plain page explains and offers other times.
  if (!data || !booked.data || new Date(data.show.start) < new Date() || data.show.availability === 'soldout') return <Seats />

  const { movie: m, theatre, show: s } = data
  const auditorium = auditoriumOf(s.id)
  const movie: TheatreMovie = {
    id: m.id,
    title: m.title,
    language: m.languages[0] ?? null,
    certificate: m.certificate,
    durationMin: m.durationMin || null,
    genre: m.genres[0] ?? null,
    posterUrl: m.posterUrl || null,
    trailerUrl: m.screenClip?.url ?? null,
  }
  const theShow: TheatreShow = { id: s.id, startsAt: s.start, auditorium, venue: theatre.name, format: s.format }

  return (
    <Suspense fallback={<LoaderShell name={auditorium} />}>
      <Theatre2DExperience movie={movie} show={theShow} bookedSeatIds={booked.data} prices={hallPrices(s.price)} onSeatConfirm={confirm} onExit={back} onUse2D={use2D} />
    </Suspense>
  )
}
