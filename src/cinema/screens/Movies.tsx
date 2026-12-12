import { MapPin, Star } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { FORMATS, type City, type Movie } from '../../data/cinema/types'
import { useDeviceTier, useReducedMotion } from '../../hooks/useDeviceTier'
import { useGo } from '../nav'
import { useMovies } from '../queries'
import { InCity } from '../ui/InCity'
import { btn, Chip, FilterPill, longDate, Page, runtime, Skeleton } from '../ui/kit'
import PosterCarousel from '../ui/PosterCarousel'

const FIRST = ['Hindi', 'English', 'Marathi', 'Telugu', 'Tamil']

function Filters({ label, all, value, onPick }: { label: string; all: string[]; value: string | null; onPick: (v: string | null) => void }) {
  return (
    <div role="group" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-1">
      <FilterPill active={value === null} onClick={() => onPick(null)} aria-label={`All ${label.toLowerCase()}s`}>
        All
      </FilterPill>
      {all.map((x) => (
        <FilterPill key={x} active={value === x} onClick={() => onPick(x)}>
          {x}
        </FilterPill>
      ))}
    </div>
  )
}

function MovieCard({ movie, to, from }: { movie: Movie; to: string; from: string }) {
  return (
    <li className="perspective-[900px]">
      <Link
        to={to}
        state={{ from }}
        className="group block h-full rounded-card border border-lav-2 bg-white p-2.5 shadow-soft transition duration-300 hover:border-grape motion-safe:hover:-translate-y-2 motion-safe:hover:rotate-x-[7deg] sm:p-3"
      >
        <img src={movie.posterUrl} alt="" loading="lazy" className="aspect-[2/3] w-full rounded-2xl bg-lav-2 object-cover" />
        <span className="block px-1.5 pb-1.5 pt-3">
          <span className="block font-sora text-[17px] font-bold leading-snug">{movie.title}</span>
          <span className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold">
            <Star className="h-4 w-4 fill-sun text-sun" aria-hidden="true" />
            {movie.votes ? (
              <>
                {movie.rating.toFixed(1)}
                <span className="sr-only">out of 10</span>
              </>
            ) : (
              movie.status === 'upcoming' ? longDate(movie.releaseDate) : 'New'
            )}
            {movie.certificate && <span className="ml-auto rounded-md border border-lav-2 bg-lav px-1.5 py-0.5 text-xs font-semibold">{movie.certificate}</span>}
          </span>
          <span className="mt-1 block text-sm text-muted">{movie.genres.slice(0, 3).join(', ')}</span>
        </span>
      </Link>
    </li>
  )
}

function Loading() {
  return (
    <Page>
      <Skeleton className="h-12 w-80 max-w-full" />
      <div className="mt-10 flex items-center justify-center gap-4 overflow-hidden">
        {[220, 280, 340, 280, 220].map((h, i) => (
          <div key={i} style={{ height: h }} className={`w-52 shrink-0 ${i % 4 ? '' : 'max-lg:hidden'}`}>
            <Skeleton className="h-full" />
          </div>
        ))}
      </div>
    </Page>
  )
}

function Listing({ city, movies }: { city: City; movies: Movie[] }) {
  const [params, setParams] = useSearchParams()
  const { state, pathname } = useLocation()
  const go = useGo()
  const tier = useDeviceTier()
  const calm = useReducedMotion()
  const [chosen, setChosen] = useState<string | null>(null)

  const known = [...new Set(movies.flatMap((m) => m.languages))]
  const languages = [...FIRST.filter((l) => known.includes(l)), ...known.filter((l) => !FIRST.includes(l)).sort()]
  const formats: string[] = FORMATS.filter((f) => movies.some((m) => m.formats.includes(f)))
  const read = (key: string, all: string[]) => {
    const v = params.get(key)
    return v && all.includes(v) ? v : null
  }
  const language = read('language', languages)
  const format = read('format', formats)
  const pick = (key: string) => (v: string | null) =>
    setParams(
      (p) => {
        if (v) p.set(key, v)
        else p.delete(key)
        return p
      },
      { replace: true, state, preventScrollReset: true },
    )

  const matching = movies.filter((m) => (!language || m.languages.includes(language)) && (!format || (m.formats as string[]).includes(format)))
  const list = matching.filter((m) => m.status === 'now')
  const soon = matching.filter((m) => m.status === 'upcoming')
  const at = Math.max(0, list.findIndex((m) => m.id === chosen))
  const movie = list[at]
  const details = (m: Movie) => `/cinema/${city.id}/movie/${m.id}`

  return (
    <div className="overflow-x-clip bg-gradient-to-b from-lav to-white to-[900px]">
      <Page>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h1 className="font-sora text-3xl font-extrabold sm:text-[42px] sm:leading-tight">Now showing in {city.name}</h1>
          <button type="button" onClick={() => go('/cinema/city')} className={btn.light}>
            <MapPin className="h-[18px] w-[18px] text-grape" aria-hidden="true" />
            Change city
          </button>
        </div>
        <div className="mt-5 grid gap-2">
          <Filters label="Language" all={languages} value={language} onPick={pick('language')} />
          <Filters label="Format" all={formats} value={format} onPick={pick('format')} />
        </div>

        {!movie ? (
          <div className="mx-auto mt-14 max-w-lg rounded-[28px] bg-lav p-8 text-center">
            <h2 className="font-sora text-xl font-bold">No films match both filters</h2>
            <p className="mt-2 text-muted">
              Nothing in {language} is playing in {format} right now.
            </p>
            <button type="button" onClick={() => setParams({}, { replace: true, state })} className={`${btn.primary} mt-5`}>
              Clear filters
            </button>
          </div>
        ) : (
          <>
            <div className="mt-6">
              <PosterCarousel movies={list} at={at} onChange={(i) => setChosen(list[i].id)} onOpen={(m) => go(details(m))} moving={tier === 'desktop' && !calm} />
            </div>
            <div className="mx-auto mt-7 max-w-3xl text-center">
              <div aria-live="polite">
                <h2 className="font-sora text-3xl font-extrabold">{movie.title}</h2>
                <p className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-muted">
                  {movie.votes > 0 && (
                    <span className="flex items-center gap-1.5 font-semibold text-navy">
                      <Star className="h-[18px] w-[18px] fill-sun text-sun" aria-hidden="true" />
                      {movie.rating.toFixed(1)}/10
                    </span>
                  )}
                  {movie.durationMin > 0 && <span>{runtime(movie.durationMin)}</span>}
                  <span>{movie.genres.join(', ')}</span>
                  {movie.certificate && <span className="rounded-md border border-lav-2 bg-white px-2 py-0.5 text-sm font-semibold text-navy">{movie.certificate}</span>}
                </p>
              </div>
              <ul className="mt-4 flex flex-wrap justify-center gap-2" aria-label="Formats">
                {movie.formats.map((f) => (
                  <li key={f} className="flex">
                    <Chip>{f}</Chip>
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button type="button" onClick={() => go(details(movie))} className={btn.light}>
                  View details
                </button>
                <button type="button" onClick={() => go(`${details(movie)}/theatres`)} className={btn.primary}>
                  Book tickets
                </button>
              </div>
            </div>

            <section className="mt-16" aria-labelledby="all-movies">
              <h2 id="all-movies" className="font-sora text-2xl font-bold sm:text-3xl">
                All movies
              </h2>
              <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-6">
                {list.map((m) => (
                  <MovieCard key={m.id} movie={m} to={details(m)} from={pathname} />
                ))}
              </ul>
            </section>
            {soon.length > 0 && (
              <section className="mt-16" aria-labelledby="coming-soon">
                <h2 id="coming-soon" className="font-sora text-2xl font-bold sm:text-3xl">
                  Coming soon
                </h2>
                <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-6">
                  {soon.map((m) => (
                    <MovieCard key={m.id} movie={m} to={details(m)} from={pathname} />
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </Page>
    </div>
  )
}

export default function Movies() {
  const { data } = useMovies()
  return <InCity loading={<Loading />}>{(city) => (data ? <Listing key={city.id} city={city} movies={data} /> : <Loading />)}</InCity>
}
