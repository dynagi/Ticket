import { Heart, Play, Share2, Star } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { City, Movie, Person } from '../../data/cinema/types'
import { useReducedMotion } from '../../hooks/useDeviceTier'
import { useGo } from '../nav'
import { useTheatres } from '../queries'
import { useSavedSet } from '../saved'
import { InMovie } from '../ui/InCity'
import { btn, Chip, count, longDate, Page, plural, runtime, Skeleton } from '../ui/kit'
import Reviews from '../ui/Reviews'
import TrailerDialog from '../ui/TrailerDialog'

const TINTS = ['bg-grape text-white', 'bg-sun text-navy', 'bg-navy text-white', 'bg-grape-dark text-white', 'bg-lav-2 text-navy']

function People({ title, people, role }: { title: string; people: Person[]; role: (p: Person) => string }) {
  const [all, setAll] = useState(false)
  const SHORT = 8
  if (!people.length) return null
  const id = title.toLowerCase()
  return (
    <section aria-labelledby={id} className="mt-14">
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="font-sora text-2xl font-bold sm:text-3xl">
          {title}
        </h2>
        {people.length > SHORT && (
          <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={btn.light}>
            {all ? 'Show fewer' : 'See all'}
          </button>
        )}
      </div>
      <ul className="mt-6 grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-8">
        {(all ? people : people.slice(0, SHORT)).map((p, i) => (
          <li key={`${p.name}-${p.role}`} className="text-center">
            {p.photoUrl ? (
              <img src={p.photoUrl} alt="" loading="lazy" className="mx-auto aspect-square w-full max-w-24 rounded-full bg-lav-2 object-cover object-[50%_20%] sm:max-w-28" />
            ) : (
              <span aria-hidden="true" className={`mx-auto grid aspect-square w-full max-w-24 place-items-center rounded-full font-sora text-2xl font-bold sm:max-w-28 ${TINTS[i % TINTS.length]}`}>
                {p.name
                  .split(' ')
                  .map((w) => w[0])
                  .slice(0, 2)
                  .join('')}
              </span>
            )}
            <span className="mt-3 block text-[15px] font-semibold leading-snug">{p.name}</span>
            {p.role && <span className="mt-0.5 block text-sm leading-snug text-muted">{role(p)}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Share({ movie }: { movie: Movie }) {
  const [done, setDone] = useState('')
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(''), 3000)
    return () => clearTimeout(t)
  }, [done])
  const share = async () => {
    const data = { title: movie.title, text: `${movie.title} on AURA`, url: window.location.href }
    try {
      if (navigator.share) return await navigator.share(data)
      await navigator.clipboard.writeText(data.url)
      setDone('Link copied')
    } catch (e) {
      // Closing the share sheet isn't a failure.
      if ((e as Error).name !== 'AbortError') setDone('Copy the link from the address bar')
    }
  }
  return (
    <>
      <button type="button" onClick={share} className={btn.light}>
        <Share2 className="h-[18px] w-[18px] text-grape" aria-hidden="true" />
        Share
      </button>
      <span role="status" className="self-center text-[15px] font-medium text-ok">
        {done}
      </span>
    </>
  )
}

/** The poster standing at an angle; it turns a little towards the pointer. */
function StandingPoster({ movie, onTrailers }: { movie: Movie; onTrailers: () => void }) {
  const card = useRef<HTMLDivElement>(null)
  const calm = useReducedMotion()
  const tilt = (x: number, y: number) => {
    if (card.current) card.current.style.transform = `rotateY(${x}deg) rotateX(${y}deg)`
  }
  return (
    <div
      className="mx-auto w-52 shrink-0 perspective-[1100px] sm:w-64 lg:mx-0 lg:w-[19rem]"
      onPointerMove={(e) => {
        if (calm || e.pointerType !== 'mouse') return
        const r = e.currentTarget.getBoundingClientRect()
        tilt(16 + ((e.clientX - r.left) / r.width - 0.5) * 14, ((e.clientY - r.top) / r.height - 0.5) * -8)
      }}
      onPointerLeave={() => tilt(16, 0)}
    >
      <div ref={card} className="transition-transform duration-300 ease-out transform-3d" style={{ transform: 'rotateY(16deg)' }}>
        <div className="relative">
          <img src={movie.posterUrl} alt={`Poster for ${movie.title}`} className="aspect-[2/3] w-full rounded-[26px] bg-lav-2 object-cover shadow-[30px_40px_60px_-30px_rgba(40,20,110,0.7)]" />
          {movie.trailers.length > 0 && (
            <button
              type="button"
              onClick={onTrailers}
              className="absolute left-1/2 top-1/2 flex min-h-11 -translate-x-1/2 -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-white px-5 font-semibold text-navy shadow-soft transition hover:bg-sun"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              Trailers ({movie.trailers.length})
            </button>
          )}
        </div>
        <div aria-hidden="true" className="pointer-events-none mt-1.5 h-16 overflow-hidden opacity-35 [mask-image:linear-gradient(#000,transparent)]">
          <img src={movie.posterUrl} alt="" className="aspect-[2/3] w-full -scale-y-100 rounded-[26px] object-cover blur-[2px]" />
        </div>
      </div>
    </div>
  )
}

function Loading() {
  return (
    <div className="bg-lav">
      <Page className="flex flex-col gap-10 lg:flex-row">
        <div className="mx-auto h-[28rem] w-[19rem] lg:mx-0">
          <Skeleton className="h-full" />
        </div>
        <div className="grid flex-1 content-start gap-5">
          <Skeleton className="h-14 max-w-md" />
          <Skeleton className="h-20 max-w-xl" />
          <Skeleton className="h-10 max-w-sm" />
          <Skeleton className="h-12 max-w-xs" />
        </div>
      </Page>
    </div>
  )
}

function Details({ city, movie }: { city: City; movie: Movie }) {
  const go = useGo()
  const [trailers, setTrailers] = useState(false)
  const interested = useSavedSet('interested')
  const keen = interested.has(movie.id)
  const { data: theatres } = useTheatres(city.id)
  const playing = theatres?.filter((t) => t.formats.some((f) => movie.formats.includes(f))).length
  const book = () => go(`/cinema/${city.id}/movie/${movie.id}/theatres`)

  return (
    <main>
      <div className="relative isolate overflow-hidden bg-lav">
        <img src={movie.backdropUrl} alt="" className="absolute inset-0 -z-10 h-full w-full scale-125 object-cover opacity-[0.13] blur-3xl saturate-150" />
        <div className="mx-auto flex max-w-[84rem] flex-col gap-8 px-4 pb-6 pt-8 sm:px-8 lg:flex-row lg:items-center lg:gap-16 lg:pb-4 lg:pl-14 lg:pt-12">
          <StandingPoster movie={movie} onTrailers={() => setTrailers(true)} />
          <div className="min-w-0 pb-6 lg:pb-14">
            <h1 className="font-sora text-4xl font-extrabold leading-[1.1] sm:text-5xl">{movie.title}</h1>
            {movie.tagline && <p className="mt-2 text-lg">{movie.tagline}</p>}

            <div className="mt-6 flex max-w-xl flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-card bg-white p-4 pl-5 shadow-soft">
              <div>
                <p className="flex flex-wrap items-center gap-x-2">
                  <Star className="h-6 w-6 fill-sun text-sun" aria-hidden="true" />
                  {movie.votes > 0 ? (
                    <>
                      <span className="font-sora text-xl font-bold">{movie.rating.toFixed(1)}/10</span>
                      <span className="text-[15px] text-muted">{plural(movie.votes, 'vote')}</span>
                    </>
                  ) : (
                    <span className="font-semibold">No votes yet</span>
                  )}
                </p>
                {movie.interested !== null && <p className="mt-0.5 text-[15px] text-muted">{count(movie.interested + (keen ? 1 : 0))} interested</p>}
              </div>
              <button type="button" aria-pressed={keen} onClick={() => interested.toggle(movie.id)} className={btn.light}>
                <Heart className={`h-[18px] w-[18px] text-grape ${keen ? 'fill-grape' : ''}`} aria-hidden="true" />
                I’m interested
              </button>
            </div>

            <ul className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-2 font-medium [&>li:not(:last-child)]:after:ml-2.5 [&>li:not(:last-child)]:after:text-grape [&>li:not(:last-child)]:after:content-['•']">
              {movie.durationMin > 0 && <li>{runtime(movie.durationMin)}</li>}
              {movie.genres.length > 0 && <li>{movie.genres.join(', ')}</li>}
              {movie.certificate && (
                <li>
                  <span className="rounded-md border border-navy/30 bg-white px-2 py-0.5 text-sm font-semibold">{movie.certificate}</span>
                </li>
              )}
              <li>{longDate(movie.releaseDate)}</li>
            </ul>

            <ul aria-label="Formats" className="mt-5 flex flex-wrap gap-2">
              {movie.formats.map((f) => (
                <li key={f} className="flex">
                  <Chip>{f}</Chip>
                </li>
              ))}
            </ul>
            <ul aria-label="Languages" className="mt-2 flex flex-wrap gap-2">
              {movie.languages.map((l) => (
                <li key={l} className="flex">
                  <Chip>{l}</Chip>
                </li>
              ))}
            </ul>

            <div className="mt-7 flex flex-wrap gap-3">
              <button type="button" onClick={book} className={`${btn.primary} min-h-13 px-9 text-lg`}>
                Book tickets
              </button>
              <Share movie={movie} />
            </div>
          </div>
        </div>
      </div>

      <Page as="div">
        <section aria-labelledby="about">
          <h2 id="about" className="font-sora text-2xl font-bold sm:text-3xl">
            About the movie
          </h2>
          <p className="mt-4 max-w-[70ch] text-lg leading-relaxed">{movie.summary}</p>
        </section>
        <People title="Cast" people={movie.cast} role={(p) => `as ${p.role}`} />
        <People title="Crew" people={movie.crew} role={(p) => p.role} />
        <Reviews movie={movie} />

        <section className="mt-16 flex flex-wrap items-center justify-between gap-6 rounded-[28px] bg-grape p-7 text-white shadow-soft sm:p-10">
          <div>
            <h2 className="font-sora text-2xl font-bold sm:text-3xl">Ready to watch {movie.title}?</h2>
            <p className="mt-1.5 text-lg">{playing ? `${plural(playing, 'theatre')} in ${city.name}` : city.name}</p>
          </div>
          <button type="button" onClick={book} className={`${btn.light} min-h-13 px-8 text-lg focus-visible:outline-white!`}>
            Choose theatre
          </button>
        </section>
      </Page>
      {trailers && <TrailerDialog movies={[movie]} onClose={() => setTrailers(false)} />}
    </main>
  )
}

export default function MovieDetails() {
  return <InMovie loading={<Loading />}>{(city, movie) => <Details key={movie.id} city={city} movie={movie} />}</InMovie>
}
