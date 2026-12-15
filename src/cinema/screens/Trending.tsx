import { ArrowRight, Play, Star } from 'lucide-react'
import { useEffect, useRef, type CSSProperties, type PointerEvent } from 'react'
import type { Movie } from '../../data/cinema/types'
import { useReducedMotion } from '../../hooks/useDeviceTier'
import PosterClip from '../ui/PosterClip'

/** The film last opened from here, so coming back finds the visitor where they left. Kept between visits. */
export const trendingPlace = { picked: null as string | null, dealt: false }

const hours = (min: number) => (min ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m` : '')

/** Tilts a card towards the pointer and moves its sheen with it. Nothing happens with less motion. */
function useTilt(calm: boolean) {
  return {
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (calm || e.pointerType === 'touch') return
      const r = e.currentTarget.getBoundingClientRect()
      const x = (e.clientX - r.left) / r.width
      const y = (e.clientY - r.top) / r.height
      e.currentTarget.style.setProperty('--rx', `${(0.5 - y) * 9}deg`)
      e.currentTarget.style.setProperty('--ry', `${(x - 0.5) * 11}deg`)
      e.currentTarget.style.setProperty('--mx', `${x * 100}%`)
    },
    onPointerLeave: (e: PointerEvent<HTMLElement>) => {
      e.currentTarget.style.setProperty('--rx', '0deg')
      e.currentTarget.style.setProperty('--ry', '0deg')
    },
  }
}

/** Light that crosses a poster as it tilts. */
const Sheen = () => (
  <span
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 opacity-0 mix-blend-soft-light transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"
    style={{ background: 'linear-gradient(105deg, transparent calc(var(--mx, 50%) - 30%), rgba(255,255,255,0.75) var(--mx, 50%), transparent calc(var(--mx, 50%) + 30%))' }}
  />
)

const tilt: CSSProperties = { transform: 'perspective(900px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))' }

/**
 * The cinema's front door: the films everyone is talking about, dealt out one after another over the
 * hall. Choosing one opens the hall's own one-poster-at-a-time view on that film.
 */
export default function Trending({ films, onPick, onTrailer }: { films: Movie[]; onPick: (m: Movie) => void; onTrailer: (m: Movie) => void }) {
  const calm = useReducedMotion()
  const hover = useTilt(calm)
  const root = useRef<HTMLElement>(null)
  // Cards are dealt only the first time; coming back, they are simply there.
  const deal = useRef(!trendingPlace.dealt && !calm)
  useEffect(() => void (trendingPlace.dealt = true), [])

  // Back from the hall: the card that was chosen is in view and has the focus.
  useEffect(() => {
    const id = trendingPlace.picked
    if (!id || !films.length) return
    const card = root.current?.querySelector<HTMLElement>(`[data-film="${CSS.escape(id)}"]`)
    card?.focus({ preventScroll: true })
    card?.scrollIntoView({ block: 'center' })
  }, [films])

  const pick = (m: Movie) => {
    trendingPlace.picked = m.id
    onPick(m)
  }
  const dealt = (i: number): { className: string; style?: CSSProperties } =>
    deal.current ? { className: 'animate-deal', style: { animationDelay: `${0.15 + i * 0.09}s` } } : { className: '' }

  const [first, ...rest] = films
  if (!first) {
    return (
      <main className="pointer-events-auto absolute inset-0 grid place-items-center px-6 text-center text-white">
        <p role="status" className="font-sora text-xl font-bold">Bringing in the films…</p>
      </main>
    )
  }
  const firstIn = dealt(0)
  return (
    <main
      ref={root}
      className="pointer-events-auto absolute inset-0 overflow-y-auto [mask-image:linear-gradient(to_bottom,transparent_3.5rem,black_5rem)] sm:[mask-image:linear-gradient(to_bottom,transparent_4.25rem,black_5.5rem)] bg-[radial-gradient(ellipse_at_30%_40%,rgba(18,10,51,0.35),rgba(11,5,32,0.86)_70%)] px-3 pb-8 pt-18 text-white backdrop-blur-[2px] sm:px-8 sm:pt-21"
    >
      <div className="mx-auto max-w-[84rem]">
        <header className={`mb-5 sm:mb-7 ${deal.current ? 'animate-rise' : ''}`}>
          <h1 className="font-sora text-3xl font-extrabold leading-tight sm:text-5xl short:text-2xl">Trending at Raj Mahal Talkies</h1>
          <p className="mt-2 max-w-xl text-[15px] leading-snug text-white/80 sm:text-base">The films everyone is talking about. Choose one to step into the hall with it.</p>
        </header>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-8 short:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
          {/* Number one: big, moving, and first in. */}
          <article className={`lg:self-start short:self-start ${firstIn.className}`} style={firstIn.style}>
            <div className="group relative mx-auto w-[min(100%,calc(58dvh*2/3))] rounded-[28px] transition-transform duration-300 ease-out lg:w-[min(100%,calc((100dvh-19rem)*2/3))] short:mx-0 short:w-[min(100%,calc(66dvh*2/3))]" style={tilt} {...hover}>
              <button
                type="button"
                data-film={first.id}
                onClick={() => pick(first)}
                aria-label={`${first.title}, number 1 trending. Open in the hall`}
                className="relative block aspect-[2/3] overflow-hidden rounded-[28px] bg-[#1a0f45] shadow-[0_40px_90px_-30px_rgba(255,190,70,0.45)] ring-1 ring-white/15 outline-offset-4 transition-shadow duration-300 group-hover:shadow-[0_50px_110px_-30px_rgba(255,190,70,0.7)] w-full"
              >
                <img src={first.posterUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
                {!calm && <PosterClip movie={first} />}
                <Sheen />
                <span className="absolute left-3 top-3 rounded-full bg-sun px-3 py-1 font-sora text-sm font-extrabold text-navy">#1 trending</span>
              </button>
            </div>
            <div className="mt-4 max-lg:text-center short:text-left">
              <h2 className="font-sora text-2xl font-extrabold leading-tight sm:text-3xl short:text-xl">{first.title}</h2>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-white/80 max-lg:justify-center short:justify-start">
                {first.rating > 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-white">
                    <Star className="h-4 w-4 fill-sun text-sun" aria-hidden="true" />
                    {first.rating.toFixed(1)}
                    <span className="sr-only"> out of 10</span>
                  </span>
                )}
                {hours(first.durationMin) && <span>{hours(first.durationMin)}</span>}
                <span>{first.genres.slice(0, 2).join(', ')}</span>
              </p>
              <div className="mt-4 flex flex-wrap gap-3 max-lg:justify-center short:justify-start">
                <button type="button" onClick={() => pick(first)} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-sun px-6 font-bold text-navy transition hover:bg-white">
                  Step inside
                  <ArrowRight className="h-[18px] w-[18px]" strokeWidth={3} aria-hidden="true" />
                </button>
                {first.trailers.length > 0 && (
                  <button type="button" onClick={() => onTrailer(first)} className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 font-semibold transition hover:border-sun hover:bg-white/15">
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    Watch trailer
                  </button>
                )}
              </div>
            </div>
          </article>

          {/* The rest, dealt one after another. */}
          <ul aria-label="More trending films" className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] lg:self-start short:grid-cols-4">
            {rest.map((m, i) => {
              const d = dealt(i + 1)
              return (
                <li key={m.id} className={d.className} style={d.style}>
                  <div className="group transition-transform duration-300 ease-out hover:-translate-y-1.5 focus-within:-translate-y-1.5" style={tilt} {...hover}>
                    <button
                      type="button"
                      data-film={m.id}
                      onClick={() => pick(m)}
                      className="relative block aspect-[2/3] w-full overflow-hidden rounded-2xl bg-[#1a0f45] text-left shadow-[0_24px_50px_-26px_rgba(0,0,0,0.9)] ring-1 ring-white/10 outline-offset-4 transition-shadow duration-300 group-hover:shadow-[0_30px_60px_-24px_rgba(140,110,255,0.65)] group-hover:ring-white/30"
                    >
                      <img src={m.posterUrl} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                      <Sheen />
                      <span aria-hidden="true" className="absolute left-2 top-2 grid h-8 min-w-8 place-items-center rounded-full bg-[#120a33]/80 px-2 font-sora text-sm font-extrabold backdrop-blur">
                        {i + 2}
                      </span>
                      <span className="sr-only">
                        {m.title}, number {i + 2} trending. Open in the hall
                      </span>
                    </button>
                    <p className="mt-2 line-clamp-2 font-semibold leading-snug" aria-hidden="true">
                      {m.title}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-sm text-white/70" aria-hidden="true">
                      {m.rating > 0 && (
                        <>
                          <Star className="h-3.5 w-3.5 fill-sun text-sun" />
                          {m.rating.toFixed(1)}
                          <span className="text-white/40">·</span>
                        </>
                      )}
                      <span className="truncate">{m.genres[0] ?? ''}</span>
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </main>
  )
}
