import { ChevronLeft, ChevronRight, Heart, MapPin, Star } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { FORMATS, type City, type Movie } from '../../data/cinema/types'
import { useTravel } from '../nav'
import { useMovies } from '../queries'
import { useSavedSet } from '../saved'
import { Credit, glass, RoundButton, useArrowKeys } from '../ui/float'
import { InCity } from '../ui/InCity'
import { btn, longDate, runtime } from '../ui/kit'
import { bookable, Choice } from '../ui/shows'
import { listen, stage, useStage, wish, type GalleryRow } from '../world/stage'

const FIRST = ['Hindi', 'English', 'Marathi', 'Telugu', 'Tamil']
const byTalk = (a: Movie, b: Movie) => b.popularity - a.popularity

/** The three walls of the gallery. */
function makeRows(films: Movie[]): GalleryRow[] {
  const now = films.filter((m) => m.status === 'now').sort(byTalk)
  const soon = films.filter((m) => m.status === 'upcoming')
  // Big openings within the week share the featured wall with what is already playing.
  const opening = soon.filter(bookable).sort(byTalk).slice(0, 2)
  return [
    { id: 'featured', label: 'Featured', films: [...opening, ...now.slice(0, 7 - opening.length)] },
    { id: 'trending', label: 'Trending', films: now },
    { id: 'soon', label: 'Coming soon', films: soon },
  ]
}

function Gallery({ city, movies }: { city: City; movies: Movie[] }) {
  const [params, setParams] = useSearchParams()
  const { state } = useLocation()
  const travel = useTravel()
  const interested = useSavedSet('interested')

  const languages = useMemo(() => {
    const known = [...new Set(movies.flatMap((m) => m.languages))]
    return [...FIRST.filter((l) => known.includes(l)), ...known.filter((l) => !FIRST.includes(l)).sort()]
  }, [movies])
  const read = (key: string, all: string[]) => {
    const v = params.get(key)
    return v && all.includes(v) ? v : null
  }
  const language = read('language', languages)
  const format = read('format', FORMATS)
  const rows = useMemo(
    () => makeRows(movies.filter((m) => (!language || m.languages.includes(language)) && (!format || (m.formats as string[]).includes(format)))),
    [movies, language, format],
  )
  const set = (changes: Record<string, string | null>) =>
    setParams(
      (p) => {
        for (const [k, v] of Object.entries(changes)) {
          if (v) p.set(k, v)
          else p.delete(k)
        }
        return p
      },
      { replace: true, state, preventScrollReset: true },
    )

  // A film clicked in the lobby wins the first time; after that the address decides.
  const wanted = params.get('film') ?? wish.film
  const asked = rows.findIndex((r) => r.id === params.get('show'))
  let row = asked
  if (row < 0) row = Math.max(0, rows.findIndex((r) => r.films.some((f) => f.id === wanted)))
  const films = rows[row].films
  const at = Math.max(0, films.findIndex((f) => f.id === wanted))
  const movie = films[at] as Movie | undefined

  useEffect(() => stage.set({ rows }), [rows])
  useEffect(() => stage.set({ row, filmAt: at }), [row, at])

  const show = (r: number, i: number) => {
    const list = rows[r].films
    wish.film = null
    set({ show: rows[r].id, film: list.length ? list[((i % list.length) + list.length) % list.length].id : null })
  }
  const turn = (by: number) => show(row, at + by)
  const open = (m: Movie) => travel(`/cinema/${city.id}/movie/${m.id}`)
  const pick = (id: string) => {
    const i = films.findIndex((f) => f.id === id)
    if (i === at) open(films[i])
    else if (i >= 0) show(row, i)
  }
  const latest = useRef({ turn, pick })
  latest.current = { turn, pick }
  useEffect(() => listen({ turn: (by) => latest.current.turn(by), pick: (id) => latest.current.pick(id) }), [])
  useArrowKeys(turn)
  const moving = useStage((s) => s.leaving)

  return (
    <main className="absolute inset-0 flex flex-col justify-between px-4 pb-3 pt-18 sm:px-8 sm:pt-21">
      <div className="mx-auto flex w-full max-w-[84rem] flex-wrap items-center justify-between gap-x-5 gap-y-2">
        <h1 className={`${glass} rounded-full! px-5 py-2 font-sora text-lg font-extrabold sm:text-2xl`}>Films in {city.name}</h1>
        <div role="group" aria-label="Section" className={`${glass} pointer-events-auto flex rounded-full! p-1`}>
          {rows.map((r, i) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={i === row}
              onClick={() => show(i, 0)}
              className={`min-h-11 rounded-full px-3.5 text-[15px] font-semibold transition sm:px-5 ${i === row ? 'bg-grape text-white' : 'hover:text-grape-dark'}`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="pointer-events-auto flex gap-2 max-sm:gap-1.5 [&_select]:max-sm:w-36 [&_select]:max-sm:pl-3 [&_select]:max-sm:pr-7 [&_select]:max-sm:text-sm [&_label_svg]:max-sm:right-2">
          <Choice label="Language" any="Any language" options={languages.map((l) => ({ id: l, label: l }))} value={language ?? ''} onPick={(v) => set({ language: v || null, film: null })} />
          <Choice label="Format" any="Any format" options={FORMATS.map((f) => ({ id: f, label: f }))} value={format ?? ''} onPick={(v) => set({ format: v || null, film: null })} />
          <button type="button" onClick={() => travel('/cinema/city')} aria-label="Change city" className={`${btn.light} px-3!`}>
            <MapPin className="h-5 w-5 text-grape" aria-hidden="true" />
            <span className="max-lg:sr-only">Change city</span>
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-3xl">
        {movie ? (
          <section aria-label="Film in front" className={`${glass} pointer-events-auto flex items-center gap-2 p-4 transition-opacity duration-300 sm:gap-5 sm:px-5 ${moving ? 'opacity-0' : ''}`}>
            <RoundButton label="Previous film" onClick={() => turn(-1)}>
              <ChevronLeft />
            </RoundButton>
            <div className="min-w-0 flex-1 text-center">
              <div aria-live="polite">
                <h2 className="font-sora text-xl font-extrabold leading-tight sm:text-3xl">{movie.title}</h2>
                <p className="mt-1.5 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 text-[15px] text-muted">
                  {movie.status === 'upcoming' && <span className="rounded-full bg-sun px-2.5 py-0.5 text-sm font-bold text-navy">In cinemas {longDate(movie.releaseDate)}</span>}
                  {movie.votes > 0 && (
                    <span className="flex items-center gap-1 font-semibold text-navy">
                      <Star className="h-4 w-4 fill-sun text-sun" aria-hidden="true" />
                      {movie.rating.toFixed(1)}/10
                    </span>
                  )}
                  {movie.durationMin > 0 && <span>{runtime(movie.durationMin)}</span>}
                  <span>{movie.genres.join(', ')}</span>
                  <span>{movie.languages.join(', ')}</span>
                </p>
              </div>
              <div className="mt-3 flex flex-wrap justify-center gap-2 sm:gap-3">
                <button type="button" onClick={() => open(movie)} className={btn.light}>
                  View details
                </button>
                {bookable(movie) ? (
                  <button type="button" onClick={() => travel(`/cinema/${city.id}/movie/${movie.id}/theatres`)} className={btn.primary}>
                    Book tickets
                  </button>
                ) : (
                  <button type="button" aria-pressed={interested.has(movie.id)} onClick={() => interested.toggle(movie.id)} className={btn.primary}>
                    <Heart className={`h-[18px] w-[18px] ${interested.has(movie.id) ? 'fill-current' : ''}`} aria-hidden="true" />
                    I’m interested
                  </button>
                )}
              </div>
            </div>
            <RoundButton label="Next film" onClick={() => turn(1)}>
              <ChevronRight />
            </RoundButton>
          </section>
        ) : (
          <section className={`${glass} pointer-events-auto p-6 text-center`}>
            <h2 className="font-sora text-xl font-bold">No films here match your filters</h2>
            <button type="button" onClick={() => set({ language: null, format: null, film: null })} className={`${btn.primary} mt-4`}>
              Clear filters
            </button>
          </section>
        )}
        <div className="mx-auto mt-2 w-fit rounded-full bg-white/75 px-3 py-1">
          <Credit real={movies[0]?.source === 'tmdb'} />
        </div>
      </div>
    </main>
  )
}

export default function Movies3D() {
  const { data } = useMovies()
  return <InCity loading={null}>{(city) => (data ? <Gallery key={city.id} city={city} movies={data} /> : null)}</InCity>
}
