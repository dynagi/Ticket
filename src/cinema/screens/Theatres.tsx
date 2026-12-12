import { Heart, RefreshCcw } from 'lucide-react'
import { useState } from 'react'
import type { City, Format, Movie } from '../../data/cinema/types'
import { useGo } from '../nav'
import { useSavedSet } from '../saved'
import HallPreview from '../ui/HallPreview'
import { InMovie } from '../ui/InCity'
import { btn, FilterPill, Page, runtime, Skeleton } from '../ui/kit'
import { Cards, Choice, DateStrip, Legend, PRICES, ShowChip, SORTS, TIMES, useShowList } from '../ui/shows'
import TheatreMap from '../ui/TheatreMap'

function Listing({ city, movie }: { city: City; movie: Movie }) {
  const go = useGo()
  const [lit, setLit] = useState<string | null>(null)
  const favourites = useSavedSet('theatres')
  const { days, date, formats, format, price, time, sort, set, clear, filtered, data, isPending, list, here, nextDay } = useShowList(city, movie)
  const base = `/cinema/${city.id}/movie/${movie.id}`
  const toCard = (id: string) => {
    const card = document.getElementById(id)
    card?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    card?.focus({ preventScroll: true })
  }

  return (
    <div className="bg-gradient-to-b from-lav to-white to-[620px]">
      <Page>
        <div className="flex items-center gap-5 sm:gap-7">
          <div className="w-20 shrink-0 perspective-[500px] sm:w-28">
            <img src={movie.posterUrl} alt="" className="aspect-[2/3] w-full rotate-y-[20deg] rounded-2xl bg-lav-2 object-cover shadow-[14px_22px_30px_-14px_rgba(40,20,110,0.7)]" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-sora text-2xl font-extrabold leading-tight sm:text-4xl">{movie.title}</h1>
            <p className="mt-1.5 text-muted">{[movie.durationMin > 0 && runtime(movie.durationMin), movie.certificate, movie.genres.join(', ')].filter(Boolean).join(' • ')}</p>
            <p className="mt-0.5 text-muted">Theatres in {city.name}</p>
            <button type="button" onClick={() => go(`/cinema/${city.id}/movies`)} className="mt-1 min-h-11 font-semibold text-grape-dark underline decoration-2 underline-offset-4 hover:text-grape">
              Change movie
            </button>
          </div>
        </div>

        <div className="mt-5">
          <DateStrip days={days} value={date} onPick={(d) => set('date', d === days[0] ? null : d)} />
        </div>
        <div className="-mx-4 mt-2 flex items-center gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-1">
          <div role="group" aria-label="Format" className="flex shrink-0 gap-2">
            <FilterPill active={!format} onClick={() => set('format', null)} aria-label="All formats">
              All
            </FilterPill>
            {formats.map((f: Format) => (
              <FilterPill key={f} active={format === f} onClick={() => set('format', f)}>
                {f}
              </FilterPill>
            ))}
          </div>
          <Choice label="Price" any="Any price" options={PRICES} value={price?.id ?? ''} onPick={(v) => set('price', v)} />
          <Choice label="Show time" any="Any time" options={TIMES} value={time?.id ?? ''} onPick={(v) => set('time', v)} />
          <Choice label="Sort" options={SORTS} value={sort.id} onPick={(v) => set('sort', v === 'near' ? null : v)} />
        </div>

        <div className="mt-6 grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(340px,27rem)]">
          <section aria-label="Theatres and showtimes">
            <div className="mb-4">
              <Legend />
            </div>
            {isPending ? (
              <Cards />
            ) : list.length ? (
              <ol className="grid gap-5">
                {list.map(({ theatre: t, shows }, i) => {
                  const liked = favourites.has(t.id)
                  return (
                    <li
                      key={t.id}
                      id={t.id}
                      tabIndex={-1}
                      aria-labelledby={`${t.id}-name`}
                      onMouseEnter={() => setLit(t.id)}
                      onMouseLeave={() => setLit(null)}
                      className={`group/hall flex flex-col gap-4 rounded-[28px] border bg-white p-4 shadow-soft transition-colors sm:flex-row sm:gap-5 ${lit === t.id ? 'border-grape' : 'border-lav-2'}`}
                    >
                      <div className="relative shrink-0 self-start max-sm:w-full">
                        <HallPreview theatre={t} posterUrl={movie.posterUrl} />
                        <span aria-hidden="true" className={`absolute left-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full font-sora text-sm font-bold ${lit === t.id ? 'bg-sun text-navy' : 'bg-white text-grape-dark'}`}>
                          {i + 1}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h2 id={`${t.id}-name`} className="font-sora text-xl font-bold leading-snug">
                              {t.name}
                            </h2>
                            <p className="text-[15px] text-muted">
                              {t.area} · {t.distanceKm.toFixed(1)} km
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-pressed={liked}
                            aria-label={`${t.name}, ${t.area}: favourite`}
                            onClick={() => favourites.toggle(t.id)}
                            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-lav-2 text-grape transition hover:border-grape"
                          >
                            <Heart className={`h-5 w-5 ${liked ? 'fill-current' : ''}`} aria-hidden="true" />
                          </button>
                        </div>
                        <ul aria-label="Amenities" className="mt-2.5 flex flex-wrap gap-1.5">
                          {t.amenities.map((a) => (
                            <li key={a} className="rounded-full bg-lav px-2.5 py-1 text-[13px] font-medium">
                              {a}
                            </li>
                          ))}
                        </ul>
                        <ul aria-label="Showtimes" className="mt-4 flex flex-wrap gap-2.5">
                          {shows.map((s) => (
                            <li key={s.id} className="flex">
                              <ShowChip show={s} onPick={() => go(`${base}/show/${s.id}/seats`)} />
                            </li>
                          ))}
                        </ul>
                        <p className="mt-3.5 flex items-center gap-2 text-sm text-muted">
                          <RefreshCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {t.cancellable ? 'Free cancellation up to 2 hours before the show' : 'Tickets can’t be cancelled'}
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ol>
            ) : (
              <div className="rounded-[28px] bg-lav p-8 text-center">
                <h2 className="font-sora text-xl font-bold">{filtered && data?.length ? 'No shows match these filters' : 'No more shows on this day'}</h2>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  {filtered && data && data.length > 0 ? (
                    <button type="button" onClick={clear} className={btn.primary}>
                      Clear filters
                    </button>
                  ) : (
                    nextDay && (
                      <button type="button" onClick={() => set('date', nextDay)} className={btn.primary}>
                        See the next day
                      </button>
                    )
                  )}
                </div>
              </div>
            )}
          </section>
          <aside className="lg:sticky lg:top-[92px]">
            <TheatreMap city={city} theatres={list.map((t) => t.theatre)} here={here} lit={lit} onLit={setLit} onPick={toCard} />
          </aside>
        </div>
      </Page>
    </div>
  )
}

export default function Theatres() {
  const loading = (
    <Page>
      <Skeleton className="mb-8 h-36 max-w-xl" />
      <Cards />
    </Page>
  )
  return <InMovie loading={loading}>{(city, movie) => <Listing city={city} movie={movie} />}</InMovie>
}
