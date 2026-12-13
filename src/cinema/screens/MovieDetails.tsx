import { gsap } from 'gsap'
import { ChevronLeft, ChevronRight, Heart, Play, Share2, Star } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { City, Movie, Person } from '../../data/cinema/types'
import { colourOf } from '../colour'
import { useReducedMotion } from '../../hooks/useDeviceTier'
import { use3D, useTravel } from '../nav'
import { useTheatres } from '../queries'
import { useSavedSet } from '../saved'
import { InMovie } from '../ui/InCity'
import { btn, Chip, count, longDate, Page, plural, runtime, Skeleton } from '../ui/kit'
import { bookable } from '../ui/shows'
import { countUp, useEnter, Words } from '../ui/enter'
import { RoundButton } from '../ui/float'
import Reviews from '../ui/Reviews'
import Ticket from '../ui/Ticket'
import TrailerDialog from '../ui/TrailerDialog'
import { listen, stage, useStage, wish } from '../world/stage'

const TINTS = ['bg-grape text-white', 'bg-sun text-night', 'bg-night text-white', 'bg-grape-dark text-white', 'bg-lav-2 text-navy']

/** Cast or crew as a strip of portraits you can swipe, scroll or step through; "See all" lays everyone out. */
function People({ title, people, role }: { title: string; people: Person[]; role: (p: Person) => string }) {
  const [all, setAll] = useState(false)
  const strip = useRef<HTMLUListElement>(null)
  const root = useRef<HTMLElement>(null)
  // Dealt from a pile on the left, each card turning over as it lands.
  useEnter(root, (t, el) => {
    const cards = [...el.querySelectorAll<HTMLElement>('[data-card]')].slice(0, 9)
    const left = cards[0]?.offsetLeft ?? 0
    t.from(cards, { x: (i: number) => left - cards[i].offsetLeft, duration: 0.8, stagger: 0.07, ease: 'power3.out' }, 0)
    t.from(cards.map((c) => c.firstElementChild), { rotateY: 105, rotateZ: (i: number) => (i % 2 ? 7 : -7), duration: 0.8, stagger: 0.07, ease: 'power3.out', clearProps: 'transform' }, 0)
    t.from(cards, { opacity: 0, duration: 0.2, stagger: 0.07 }, 0)
  })
  if (!people.length) return null
  const id = title.toLowerCase()
  const step = (by: number) => strip.current?.scrollBy({ left: by * strip.current.clientWidth * 0.8, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  return (
    <section ref={root} aria-labelledby={id} className="mt-20">
      <div className="flex items-center gap-2">
        <h2 id={id} className="mr-auto font-sora text-2xl font-bold sm:text-3xl">
          {title}
        </h2>
        {people.length > 6 && (
          <>
            <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={btn.light}>
              {all ? 'Show fewer' : 'See all'}
            </button>
            {!all && (
              <span className="flex gap-2 max-sm:hidden">
                <RoundButton label={`Scroll ${id} back`} onClick={() => step(-1)}>
                  <ChevronLeft />
                </RoundButton>
                <RoundButton label={`Scroll ${id} forward`} onClick={() => step(1)}>
                  <ChevronRight />
                </RoundButton>
              </span>
            )}
          </>
        )}
      </div>
      <ul
        ref={strip}
        tabIndex={all ? undefined : 0}
        aria-labelledby={id}
        className={
          all
            ? 'mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6'
            : '-mx-4 mt-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-8 pt-3 [scrollbar-width:none] sm:-mx-8 sm:scroll-px-8 sm:px-8'
        }
      >
        {people.map((p, i) => (
          <li key={`${p.name}-${p.role}`} data-card className={`perspective-[700px] ${all ? '' : 'w-36 shrink-0 snap-start sm:w-44'}`}>
            <div className="group h-full overflow-hidden rounded-card border border-lav-2 bg-paper text-center shadow-soft transition-[translate,rotate,border-color] duration-300 hover:border-accent motion-safe:hover:-translate-y-2 motion-safe:hover:rotate-y-[-9deg]">
              {p.photoUrl ? (
                <img src={p.photoUrl} alt="" loading="lazy" className="aspect-[4/5] w-full bg-lav-2 object-cover object-[50%_20%] transition-[scale] duration-500 motion-safe:group-hover:scale-106" />
              ) : (
                <span aria-hidden="true" className={`grid aspect-[4/5] w-full place-items-center font-sora text-4xl font-bold ${TINTS[i % TINTS.length]}`}>
                  {p.name
                    .split(' ')
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join('')}
                </span>
              )}
              <span className="block px-3 pt-3 text-[15px] font-semibold leading-snug">{p.name}</span>
              <span className="mt-0.5 block px-3 pb-4 text-sm leading-snug text-muted">{p.role && role(p)}</span>
            </div>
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
        <Share2 className="h-[18px] w-[18px] text-accent" aria-hidden="true" />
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
      <div ref={card} className="transition-transform duration-300 ease-out" style={{ transform: 'rotateY(16deg)' }}>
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
  const threeD = use3D()
  // In 3D you wait in front of the closed curtains.
  if (threeD) return <div className="min-h-dvh" />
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

function Interested({ movie }: { movie: Movie }) {
  const interested = useSavedSet('interested')
  const keen = interested.has(movie.id)
  return (
    <button type="button" aria-pressed={keen} onClick={() => interested.toggle(movie.id)} className={btn.light}>
      <Heart key={String(keen)} className={`h-[18px] w-[18px] text-accent ${keen ? 'animate-pop fill-current' : ''}`} aria-hidden="true" />
      I’m interested
    </button>
  )
}

/** Title, rating, length, formats and the booking buttons, for the simple page. */
function Facts({ movie, onBook }: { movie: Movie; onBook: () => void }) {
  const interested = useSavedSet('interested')
  const keen = interested.has(movie.id)
  return (
    <>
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
        <Interested movie={movie} />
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
        <button type="button" onClick={onBook} className={`${btn.primary} min-h-13 px-9 text-lg`}>
          Book tickets
        </button>
        <Share movie={movie} />
      </div>
    </>
  )
}

/** The same facts set straight on the stage, coming in as the curtains part. */
function StageHero({ movie, onBook, onTrailers, hero }: { movie: Movie; onBook: () => void; onTrailers: () => void; hero: RefObject<HTMLDivElement | null> }) {
  const text = useRef<HTMLDivElement>(null)
  const calm = useReducedMotion()
  const ready = useStage((s) => s.ready)
  const leaving = useStage((s) => s.leaving)
  const watching = useStage((s) => s.watching)
  const away = leaving || watching
  const interested = useSavedSet('interested')
  const [late, setLate] = useState(false)
  const start = ready || late

  useEffect(() => {
    // Going back to the gallery opens on this film.
    wish.film = movie.id
    stage.set({ movie })
  }, [movie])
  const trailers = useRef(onTrailers)
  trailers.current = onTrailers
  useEffect(() => listen({ pick: () => trailers.current() }), [])
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => stage.set({ covered: !e.isIntersecting }))
    if (hero.current) seen.observe(hero.current)
    // Whatever happens to the scene, the page can be read.
    const wait = window.setTimeout(() => setLate(true), 6000)
    return () => {
      seen.disconnect()
      window.clearTimeout(wait)
      stage.set({ covered: false })
    }
  }, [hero])

  // Once started it never goes back, so scrolling down and up again finds the words in place.
  const begun = useRef(false)
  if (start) begun.current = true
  const on = begun.current
  useLayoutEffect(() => {
    const el = text.current
    if (!el || calm) return
    if (!on) return void (el.style.visibility = 'hidden')
    el.style.visibility = ''
    const scope = gsap.context(() => {
      const t = gsap.timeline({ delay: 0.85 })
      t.from('[data-word]', { yPercent: 115, rotate: 6, transformOrigin: '0% 100%', duration: 0.85, stagger: 0.08, ease: 'power4.out' })
      t.from('[data-in]', { y: 28, opacity: 0, duration: 0.6, stagger: 0.09, ease: 'power3.out' }, 0.3)
      if (movie.votes > 0) countUp(t, el.querySelector('[data-score]'), movie.rating, 0.5)
    }, el)
    return () => scope.revert()
  }, [on, calm, movie])

  // Scrolling lifts the words away faster than the page, while the camera moves in behind them.
  useEffect(() => {
    if (calm) return
    const onScroll = () => {
      if (!text.current) return
      const s = window.matchMedia('(min-width: 1024px)').matches ? Math.min(1, window.scrollY / (window.innerHeight * 0.75)) : 0
      text.current.style.translate = `0 ${-s * 70}px`
      text.current.style.opacity = String(1 - s)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [calm])

  return (
    <section ref={hero} className="relative isolate flex min-h-[calc(100dvh-69px)] flex-col justify-end">
      {/* Shade behind the words. */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 -z-10 bg-[linear-gradient(to_top,#0d0628_2%,rgba(13,6,40,0.85)_32%,transparent_62%)] transition-opacity duration-700 lg:bg-[linear-gradient(to_top,#0d0628,transparent_22%),radial-gradient(75%_95%_at_0%_100%,rgba(13,6,40,0.96)_25%,rgba(13,6,40,0.72)_52%,transparent_78%)] ${!on || away ? 'opacity-0' : 'opacity-100 delay-500'}`}
      />
      <div className={`mx-auto w-full max-w-[84rem] px-4 pb-10 pt-[46dvh] transition-opacity duration-300 sm:px-8 lg:pb-14 lg:pt-10 ${away ? 'opacity-0' : ''}`}>
        <div ref={text} className="lg:max-w-[54%]">
          <h1 className={`text-balance font-sora font-extrabold leading-[1.04] tracking-tight ${movie.title.length > 26 ? 'text-4xl sm:text-6xl' : 'text-5xl sm:text-7xl'}`}>
            <Words mask>{movie.title}</Words>
          </h1>
          {movie.tagline && (
            <p data-in className="mt-4 text-xl sm:text-2xl">
              {movie.tagline}
            </p>
          )}
          <ul data-in className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[17px] font-medium">
            <li className="flex items-center gap-1.5">
              <Star className="h-6 w-6 fill-sun text-sun" aria-hidden="true" />
              {movie.votes > 0 ? (
                <>
                  <span className="font-sora text-2xl font-bold">
                    <span data-score className="tabular-nums">
                      {movie.rating.toFixed(1)}
                    </span>
                    /10
                  </span>
                  <span className="ml-1 text-[15px] text-muted">{plural(movie.votes, 'vote')}</span>
                </>
              ) : (
                'No votes yet'
              )}
            </li>
            {movie.durationMin > 0 && <li>{runtime(movie.durationMin)}</li>}
            {movie.genres.length > 0 && <li>{movie.genres.join(', ')}</li>}
            {movie.certificate && (
              <li>
                <span className="rounded-md border border-navy/45 px-2 py-0.5 text-sm font-semibold">{movie.certificate}</span>
              </li>
            )}
            {movie.interested !== null && <li className="text-[15px] text-muted">{count(movie.interested + (interested.has(movie.id) ? 1 : 0))} interested</li>}
          </ul>
          <div className="pointer-events-auto mt-7 flex flex-wrap gap-3 lg:-mr-24">
            <div data-in className="max-sm:w-full">
              <button type="button" onClick={onBook} className={`${btn.sun} relative min-h-13 overflow-hidden px-9 text-lg max-sm:w-full`}>
                <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1/3 animate-sheen bg-gradient-to-r from-transparent via-white/70 to-transparent motion-reduce:hidden" />
                <span className="relative">Book tickets</span>
              </button>
            </div>
            {movie.trailers.length > 0 && (
              <div data-in className="max-sm:w-full">
                <button type="button" onClick={onTrailers} className={`${btn.light} min-h-13 max-sm:w-full`}>
                  <Play className="h-5 w-5 fill-current text-accent" aria-hidden="true" />
                  Watch {movie.trailers[0].kind ?? 'trailer'}
                </button>
              </div>
            )}
            <div data-in className="flex flex-wrap gap-3 [&>button]:min-h-13">
              <Interested movie={movie} />
              <Share movie={movie} />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** The story in large type whose words light up as it comes into view, beside the practical facts. */
function About({ movie }: { movie: Movie }) {
  const root = useRef<HTMLElement>(null)
  useEnter(root, (t, el) => {
    t.from('[data-word]', { opacity: 0.2, duration: 0.5, stagger: 1.4 / Math.max(20, el.querySelectorAll('[data-word]').length), ease: 'none' })
    t.from('[data-fact]', { x: 50, opacity: 0, duration: 0.6, stagger: 0.08, ease: 'power3.out' }, 0.15)
  })
  const jobs = [...new Set(movie.crew.map((p) => p.role))].slice(0, 2)
  const facts: [string, ReactNode][] = [
    ...jobs.map((job): [string, ReactNode] => [job, movie.crew.filter((p) => p.role === job).map((p) => p.name).join(', ')]),
    ['In cinemas', longDate(movie.releaseDate)],
    ['Languages', movie.languages.join(', ')],
    [
      'Formats',
      <span className="flex flex-wrap gap-2">
        {movie.formats.map((f) => (
          <Chip key={f}>{f}</Chip>
        ))}
      </span>,
    ],
  ]
  return (
    <section ref={root} aria-labelledby="about" className="grid gap-10 overflow-x-clip lg:grid-cols-[1fr_24rem] lg:gap-20">
      <div>
        <h2 id="about" className="font-sora text-2xl font-bold sm:text-3xl">
          About the movie
        </h2>
        <p className={`mt-5 max-w-[52ch] leading-normal ${movie.summary.length > 320 ? 'text-lg sm:text-xl' : 'text-xl sm:text-[1.65rem]'}`}>
          <Words>{movie.summary}</Words>
        </p>
      </div>
      <dl className="grid content-start">
        {facts.map(([name, value]) => (
          <div key={name} data-fact className="grid grid-cols-[7rem_1fr] gap-4 border-t border-lav-2 py-3.5 last:border-b">
            <dt className="text-muted">{name}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Keeps booking one tap away once the main button has scrolled off. */
function BookBar({ movie, shown, onBook }: { movie: Movie; shown: boolean; onBook: () => void }) {
  return (
    <div inert={!shown} className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-4 transition duration-500 ease-out ${shown ? '' : 'translate-y-[130%] opacity-0'}`}>
      <div className={`mx-auto flex max-w-2xl items-center gap-4 rounded-full border border-lav-2 bg-paper p-2 text-navy shadow-soft ${shown ? 'pointer-events-auto' : ''}`}>
        <img src={movie.posterUrl} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover object-[50%_25%]" />
        <p className="min-w-0 flex-1 truncate font-sora font-bold">{movie.title}</p>
        <button type="button" onClick={onBook} className={`${btn.sun} shrink-0`}>
          Book tickets
        </button>
      </div>
    </div>
  )
}

function Details({ city, movie }: { city: City; movie: Movie }) {
  const travel = useTravel()
  const threeD = use3D()
  const [trailers, setTrailers] = useState(false)
  const { data: theatres } = useTheatres(city.id)
  // On the stage, the trailer plays on the big screen: back to the top, and everything else makes room.
  const watch = (on: boolean) => {
    if (on && threeD) window.scrollTo({ top: 0, behavior: 'smooth' })
    stage.set({ watching: on && threeD })
    setTrailers(on)
  }
  useEffect(() => () => stage.set({ watching: false }), [threeD])
  const playing = theatres?.filter((t) => t.formats.some((f) => movie.formats.includes(f))).length
  // With the stage in view, its curtains get time to close first.
  const book = () => travel(`/cinema/${city.id}/movie/${movie.id}/theatres`, stage.get().covered ? 330 : 780)

  const hero = useRef<HTMLDivElement>(null)
  const ticket = useRef<HTMLDivElement>(null)
  const [bar, setBar] = useState(false)
  useEffect(() => {
    const inView = new Map<Element, boolean>()
    const seen = new IntersectionObserver((all) => {
      for (const e of all) inView.set(e.target, e.isIntersecting)
      setBar(![...inView.values()].some(Boolean))
    })
    for (const el of [hero.current, ticket.current]) if (el) seen.observe(el)
    return () => seen.disconnect()
  }, [threeD])

  const [colour, setColour] = useState('108 59 255')
  useEffect(() => {
    let on = true
    colourOf(movie.posterUrl, (c) => void (on && c && setColour(c.map((v) => Math.round(v * 255)).join(' '))))
    return () => {
      on = false
    }
  }, [movie.posterUrl])

  return (
    <main>
      {threeD ? (
        <StageHero movie={movie} onBook={book} onTrailers={() => watch(true)} hero={hero} />
      ) : (
        <div ref={hero} className="relative isolate overflow-hidden bg-lav">
          <img src={movie.backdropUrl} alt="" className="absolute inset-0 -z-10 h-full w-full scale-125 object-cover opacity-[0.13] blur-3xl saturate-150" />
          <div className="mx-auto flex max-w-[84rem] flex-col gap-8 px-4 pb-6 pt-8 sm:px-8 lg:flex-row lg:items-center lg:gap-16 lg:pb-4 lg:pl-14 lg:pt-12">
            <StandingPoster movie={movie} onTrailers={() => watch(true)} />
            <div className="min-w-0 pb-6 lg:pb-14">
              <Facts movie={movie} onBook={book} />
            </div>
          </div>
        </div>
      )}

      <div className={`pointer-events-auto relative ${threeD ? 'bg-[#0d0628]' : 'bg-white'}`}>
        {threeD && (
          // The film's own colour glows behind the page.
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{ background: `radial-gradient(60rem 40rem at 100% 12%, color-mix(in srgb, rgb(${colour} / 0.3), rgb(108 59 255 / 0.3)), transparent 70%), radial-gradient(60rem 46rem at 0% 62%, rgb(108 59 255 / 0.24), transparent 70%)` }}
          />
        )}
        <Page as="div" className="relative sm:pb-24 sm:pt-16">
          <About movie={movie} />
          <People title="Cast" people={movie.cast} role={(p) => `as ${p.role}`} />
          <People title="Crew" people={movie.crew} role={(p) => p.role} />
          <Reviews movie={movie} />
          <Ticket
            ref={ticket}
            movie={movie}
            onBook={book}
            note={!bookable(movie) ? `In cinemas ${longDate(movie.releaseDate)}` : playing ? `${plural(playing, 'theatre')} in ${city.name}` : city.name}
          />
        </Page>
      </div>
      <BookBar movie={movie} shown={bar} onBook={book} />
      {trailers && <TrailerDialog movies={[movie]} stage={threeD} onClose={() => watch(false)} />}
    </main>
  )
}

export default function MovieDetails() {
  return <InMovie loading={<Loading />}>{(city, movie) => <Details key={movie.id} city={city} movie={movie} />}</InMovie>
}
