// The seat step with 3D on: loads the show and its sold seats, then opens the theatre in the
// show's own format (2D, 3D, IMAX, 4DX or Dolby Atmos). `?format=imax` opens another format's
// hall as a preview. The theatre's code and the 3D engine download only when this page opens.

import files from 'virtual:movie-files'
import { lazy, Suspense, useCallback } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { THEATRE_TRAILERS } from '../../config/theatreTrailers'
import { auditoriumOf, hallPrices, saveChosenSeat, soldSeats } from '../../data/cinema/hallSeats'
import { useBack } from '../../cinema/nav'
import { useBookedSeats, useShow } from '../../cinema/queries'
import Seats from '../../cinema/screens/Seats'
import type { ChosenSeat } from './camera/director'
import { formatKeyOf, isFormatKey, type FormatKey } from './config/formats'
import type { TheatreMovie, TheatreShow } from './types'
import LoaderShell from './ui/LoaderShell'

const TheatreExperience = lazy(() => import('./TheatreExperience'))

const there = new Set(files)
/** A trailer made for this hall (a 4DX special, say), when its file is on this computer. */
const hallTrailer = (movieId: string, format: FormatKey) => THEATRE_TRAILERS.find((t) => t.movieId === movieId && t.formats.includes(format) && there.has(t.video))

export default function TheatrePage() {
  const { city = '', movieId = '', showId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const show = useShow(city, movieId, showId)
  const booked = useBookedSeats(city, movieId, showId)
  const back = useBack()
  const use2D = useCallback(() => setParams({ view: '2d' }, { replace: true }), [setParams])
  const confirm = useCallback((seat: ChosenSeat) => saveChosenSeat({ showId, id: seat.id, tier: seat.tier, price: seat.price }), [showId])
  const showData = show.data?.show
  const preview = useCallback((k: FormatKey) => (showData ? soldSeats(showData, k) : []), [showData])
  const pickFormat = useCallback(
    (k: FormatKey) =>
      setParams(
        (p) => {
          const next = new URLSearchParams(p)
          if (showData && k === formatKeyOf(showData.format)) next.delete('format')
          else next.set('format', k)
          return next
        },
        { replace: true },
      ),
    [setParams, showData],
  )

  if (params.get('view') === '2d') return <Seats />
  if (show.isPending || booked.isPending) return <LoaderShell name="the theatre" />
  const data = show.data
  // Missing, started or sold-out shows: the plain page explains and offers other times.
  if (!data || !booked.data || new Date(data.show.start) < new Date() || data.show.availability === 'soldout') return <Seats />

  const { movie: m, theatre, show: s } = data
  const own = formatKeyOf(s.format)
  const asked = params.get('format')
  const format = isFormatKey(asked) ? asked : own
  const auditorium = auditoriumOf(s.id)
  // ?quality=high or ?quality=low forces the drawing quality; otherwise it suits the device.
  const askedQuality = params.get('quality')
  const quality = askedQuality === 'high' || askedQuality === 'low' ? askedQuality : undefined
  const special = hallTrailer(m.id, format)
  const movie: TheatreMovie = {
    id: m.id,
    title: m.title,
    language: m.languages[0] ?? null,
    certificate: m.certificate,
    durationMin: m.durationMin || null,
    genre: m.genres[0] ?? null,
    posterUrl: m.posterUrl || null,
    trailerUrl: special?.video ?? m.screenClip?.url ?? null,
    sideTrailerUrls: special?.sideVideos,
  }
  const theShow: TheatreShow = { id: s.id, startsAt: s.start, auditorium, venue: theatre.name, format: s.format }

  return (
    <Suspense fallback={<LoaderShell name={auditorium} />}>
      <TheatreExperience
        format={format}
        movie={movie}
        show={theShow}
        bookedSeatIds={booked.data}
        prices={hallPrices(s.price, own)}
        effectsTimeline={format === '4dx' || format === 'screenx4' ? special?.fx4 : undefined}
        sideScreenTimeline={format === 'screenx4' ? special?.sides : undefined}
        quality={quality}
        previewBookedSeatIds={preview}
        onFormatChange={pickFormat}
        onSeatConfirm={confirm}
        onExit={back}
        onUse2D={use2D}
      />
    </Suspense>
  )
}
