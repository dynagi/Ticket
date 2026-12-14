import { ArrowLeft, DoorOpen, Eye, Footprints, Heart, RefreshCcw, Star } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { City, Format, Movie } from '../../data/cinema/types'
import { useTravel } from '../nav'
import { useSavedSet } from '../saved'
import { Doorstep, MiniDistrict, WalkPad } from '../ui/DistrictHUD'
import { Credit, glass } from '../ui/float'
import { InMovie } from '../ui/InCity'
import { btn, clock, plural } from '../ui/kit'
import { bookable, Choice, DateStrip, Legend, PRICES, ShowChip, SORTS, TIMES, useShowList } from '../ui/shows'
import { theatreSource } from '../../data/cinema/theatres'
import { listen, stage, useStage, wish } from '../world/stage'

function District({ city, movie }: { city: City; movie: Movie }) {
  const travel = useTravel()
  const favourites = useSavedSet('theatres')
  const lit = useStage((s) => s.lit)
  const onFoot = useStage((s) => s.walk)
  const inside = useStage((s) => s.inside)
  const entering = useStage((s) => s.entering)
  const [cardsFocus, setCardsFocus] = useState(false)
  const s = useShowList(city, movie)
  const { list, here } = s
  const picked = list.find((t) => t.theatre.id === s.params.get('theatre'))
  const pickedId = picked?.theatre.id ?? null
  const panel = useRef<HTMLDivElement>(null)

  const key = list.map((t) => t.theatre.id).join()
  useEffect(() => {
    stage.set({ theatres: list.map((t) => t.theatre), here })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, here])
  useEffect(() => {
    wish.film = movie.id
    stage.set({ movie })
  }, [movie])
  useEffect(() => {
    stage.set({ theatre: pickedId, lit: null })
    if (panel.current) panel.current.scrollTop = 0
  }, [pickedId])
  useEffect(() => () => stage.set({ theatre: null, lit: null, walk: false, near: null, entering: null, inside: null }), [])

  const choose = (id: string | null) => {
    setCardsFocus(true)
    s.set('theatre', id)
    // On foot, choosing a cinema walks you in through its doors.
    if (id && stage.get().walk) stage.set({ entering: id })
    if (!id) stage.set({ entering: null, inside: null })
  }
  const latest = useRef({ choose, pickedId })
  latest.current = { choose, pickedId }
  useEffect(() => listen({ pick: (id) => latest.current.choose(id), hover: (id) => stage.set({ lit: id }) }), [])
  // Esc first steps back from one theatre to the whole city.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !latest.current.pickedId) return
      e.preventDefault()
      latest.current.choose(null)
    }
    // Ahead of the app's own Esc, which would leave the page.
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  // Keep the keyboard where the panel changed.
  useEffect(() => {
    if (cardsFocus) panel.current?.focus({ preventScroll: true })
  }, [pickedId, cardsFocus])

  const t = picked?.theatre
  const toggle = (
    <button
      type="button"
      onClick={() => stage.set({ walk: !onFoot, near: null })}
      className={`${btn.light} w-full justify-center px-4!`}
    >
      {onFoot ? <Eye className="h-4 w-4" aria-hidden="true" /> : <Footprints className="h-4 w-4" aria-hidden="true" />}
      {onFoot ? 'See the district from above' : 'Walk the district'}
    </button>
  )

  return (
    <main className="absolute inset-0 flex flex-col justify-end px-3 pb-3 pt-20 sm:px-8 lg:justify-start lg:pt-21">
      {onFoot && !inside && !entering && (
        <>
          <Doorstep theatres={list.map((x) => x.theatre)} onEnter={(id) => choose(id)} />
          <div className="pointer-events-none absolute bottom-3 right-3 flex flex-col items-end gap-3 lg:bottom-6 lg:right-8">
            <div className="pointer-events-auto h-36 w-36 sm:h-44 sm:w-44">
              <MiniDistrict theatres={list.map((x) => x.theatre)} onPick={(id) => choose(id)} />
            </div>
            <WalkPad />
          </div>
        </>
      )}
      <div className={`${glass} pointer-events-auto flex w-full flex-col overflow-hidden lg:max-h-[calc(100dvh-7.5rem)] lg:w-[29rem] ${onFoot && !t ? 'max-h-[34dvh]' : 'max-h-[54dvh]'}`}>
        <div className="border-b border-lav-2 px-5 pb-2 pt-4">
          <h1 className="font-sora text-xl font-extrabold leading-tight">{t ? t.name : `Theatres in ${city.name}`}</h1>
          {inside && <p className="text-[13px] font-semibold text-grape-dark">You’re inside</p>}
          <p className="text-[15px] text-muted">{t ? `${t.area}, ${t.distanceKm.toFixed(1)} km ${here ? 'from you' : 'from the centre'}` : `Showing ${movie.title}`}</p>
          <div className="[&_button]:w-[62px] [&_button]:rounded-2xl [&_button]:py-1.5 [&>div]:mx-0! [&>div]:gap-1.5 [&>div]:px-0! [&>div]:pb-2">
            <DateStrip days={s.days} value={s.date} onPick={(d) => s.set('date', d === s.days[0] ? null : d)} />
          </div>
          <div className="pb-2">
            {inside ? (
              <button type="button" onClick={() => stage.set({ inside: null, entering: null })} className={`${btn.light} w-full justify-center px-4!`}>
                <DoorOpen className="h-4 w-4" aria-hidden="true" />
                Back out to the street
              </button>
            ) : (
              toggle
            )}
          </div>
          {onFoot && (
            <p className="pb-2 text-[13px] text-muted">
              {inside
                ? 'You’re in the foyer. W A S D to walk, drag to look round; the trailer is playing over the doors to the hall. Pick a showtime to go in and choose your seat.'
                : 'W A S D or the arrows to walk, drag to look round, Shift to run. Click a cinema, or walk to its doors.'}
            </p>
          )}
        </div>

        <div ref={panel} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto px-5 py-4 outline-none!">
          {t && picked ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button type="button" onClick={() => choose(null)} className={`${btn.light} px-4!`}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  All theatres
                </button>
                <button type="button" aria-pressed={favourites.has(t.id)} onClick={() => favourites.toggle(t.id)} className={`${btn.light} px-4!`}>
                  <Heart className={`h-4 w-4 text-grape ${favourites.has(t.id) ? 'fill-current' : ''}`} aria-hidden="true" />
                  Favourite
                </button>
              </div>
              <p className="mt-4 flex items-center gap-1.5 font-semibold">
                <Star className="h-5 w-5 fill-sun text-sun" aria-hidden="true" />
                {t.rating.toFixed(1)}/5 <span className="rounded-full bg-lav px-2.5 py-0.5 text-[13px] font-medium text-muted">Demo rating</span>
              </p>
              {!inside && (
                <button
                  type="button"
                  onClick={() => stage.set({ walk: true, entering: t.id })}
                  className={`${btn.primary} mt-4 w-full justify-center`}
                >
                  <DoorOpen className="h-5 w-5" aria-hidden="true" />
                  Go inside {t.name.length > 18 ? 'the cinema' : t.name}
                </button>
              )}
              <h2 className="mt-5 font-sora text-lg font-bold">Showtimes</h2>
              <ul className="mt-2.5 flex flex-wrap gap-2">
                {picked.shows.map((x) => (
                  <li key={x.id} className="flex">
                    <ShowChip show={x} onPick={() => travel(`/cinema/${city.id}/movie/${movie.id}/show/${x.id}/seats`)} />
                  </li>
                ))}
              </ul>
              <div className="mt-3">
                <Legend />
              </div>
              <h2 className="mt-5 font-sora text-lg font-bold">Halls and facilities</h2>
              <ul className="mt-2.5 flex flex-wrap gap-1.5">
                {[...t.formats, ...t.amenities].map((a) => (
                  <li key={a} className="rounded-full bg-lav px-3 py-1 text-sm font-medium">
                    {a}
                  </li>
                ))}
              </ul>
              <p className="mt-4 flex items-center gap-2 text-sm text-muted">
                <RefreshCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {t.cancellable ? 'Free cancellation up to 2 hours before the show' : 'Tickets can’t be cancelled'}
              </p>
            </>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 [&_select]:pl-3.5 [&_select]:pr-8 [&_select]:text-sm [&_svg]:right-2.5">
                <Choice label="Format" any="Any format" options={s.formats.map((f: Format) => ({ id: f, label: f }))} value={s.format ?? ''} onPick={(v) => s.set('format', v)} />
                <Choice label="Price" any="Any price" options={PRICES} value={s.price?.id ?? ''} onPick={(v) => s.set('price', v)} />
                <Choice label="Show time" any="Any time" options={TIMES} value={s.time?.id ?? ''} onPick={(v) => s.set('time', v)} />
                <Choice label="Sort" options={SORTS} value={s.sort.id} onPick={(v) => s.set('sort', v === 'near' ? null : v)} />
              </div>
              {list.length ? (
                <ol className="mt-4 grid gap-2.5">
                  {list.map(({ theatre, shows }, i) => {
                    const open = shows.filter((x) => x.availability !== 'soldout')
                    return (
                      <li key={theatre.id}>
                        <button
                          type="button"
                          onClick={() => choose(theatre.id)}
                          onMouseEnter={() => stage.set({ lit: theatre.id })}
                          onMouseLeave={() => stage.set({ lit: null })}
                          onFocus={() => stage.set({ lit: theatre.id })}
                          onBlur={() => stage.set({ lit: null })}
                          className={`flex w-full items-start gap-3.5 rounded-[20px] border p-3.5 text-left transition ${lit === theatre.id ? 'border-grape bg-lav' : 'border-lav-2 bg-white'}`}
                        >
                          <span aria-hidden="true" className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-sora text-sm font-bold ${lit === theatre.id ? 'bg-sun text-navy' : 'bg-grape text-white'}`}>
                            {i + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-sora font-bold leading-snug">{theatre.name}</span>
                            <span className="block text-sm text-muted">
                              {theatre.area}, {theatre.distanceKm.toFixed(1)} km
                            </span>
                            <span className="mt-1 block text-sm font-medium">
                              {open.length ? `${plural(open.length, 'show')} from ${clock(open[0].start)}` : 'Sold out'}
                            </span>
                          </span>
                          <span className="flex items-center gap-1 text-sm font-semibold">
                            <Star className="h-4 w-4 fill-sun text-sun" aria-hidden="true" />
                            {theatre.rating.toFixed(1)}
                            <span className="sr-only">out of 5, demo rating</span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ol>
              ) : (
                !s.isPending && (
                  <div className="mt-4 rounded-[20px] bg-lav p-6 text-center">
                    <h2 className="font-sora text-lg font-bold">
                      {!bookable(movie) ? 'Booking isn’t open yet' : s.filtered && s.data?.length ? 'No shows match these filters' : 'No more shows on this day'}
                    </h2>
                    {!bookable(movie) ? (
                      <p className="mt-2 text-muted">Seats open a week before release.</p>
                    ) : s.filtered && s.data?.length ? (
                      <button type="button" onClick={s.clear} className={`${btn.primary} mt-4`}>
                        Clear filters
                      </button>
                    ) : (
                      s.nextDay && (
                        <button type="button" onClick={() => s.set('date', s.nextDay!)} className={`${btn.primary} mt-4`}>
                          See the next day
                        </button>
                      )
                    )}
                  </div>
                )
              )}
              <p className="mt-4 text-[13px] text-muted">
                {theatreSource === 'demo'
                  ? 'Theatres, ratings, showtimes and prices are demo data. The city model is a sketch, not exact streets.'
                  : `Cinemas and their positions are real, from ${theatreSource === 'google' ? 'Google Places' : 'OpenStreetMap'}; the district is laid out from their real bearings and distances, scaled to a walk. Showtimes, prices, halls and facilities are demo data.`}
              </p>
              {movie.source === 'tmdb' && (
                <div className="mt-2 [&>p]:text-left [&>p]:text-muted">
                  <Credit real />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  )
}

export default function Theatres3D() {
  return <InMovie loading={null}>{(city, movie) => <District city={city} movie={movie} />}</InMovie>
}
