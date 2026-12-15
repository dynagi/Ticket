import { ArrowRight, ChevronLeft, ChevronRight, LayoutGrid } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { LOBBY } from '../../config/lobby'
import type { Movie } from '../../data/cinema/types'
import { useReducedMotion } from '../../hooks/useDeviceTier'
import { auraStore, useAura } from '../../store/useAuraStore'
import { gallery } from '../lobby/gallery'
import { hall, useHall } from '../lobby/hall'
import LobbyMenu from '../lobby/LobbyMenu'
import LobbyPlain from '../lobby/LobbyPlain'
import { cinemaSound } from '../lobby/sound'
import { useLobby, type LobbyState } from '../lobby/useLobby'
import { lookFor, poolOf } from '../lobby/walls'
import { use3D, useBack, useTravel } from '../nav'
import { useSaved } from '../saved'
import { btn } from '../ui/kit'
import TrailerDialog from '../ui/TrailerDialog'
import { listen, stage, useStage, wish } from '../world/stage'
import type { Look } from '../lobby/hall'
import Gallery from './Gallery'

/** Says what a button does, and its key, while it is pointed at or focused. */
const Tip = ({ children }: { children: string }) => (
  <span aria-hidden="true" className="pointer-events-none absolute bottom-[calc(100%+10px)] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#120a33] px-3 py-1.5 text-sm font-medium text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 max-lg:hidden">
    {children}
  </span>
)
const round =
  'group pointer-events-auto relative grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/30 bg-white/10 text-white transition hover:border-sun hover:bg-sun hover:text-navy'
const two = (n: number) => String(n).padStart(2, '0')

/** "Welcome to Raj Mahal Talkies", then what is inside, while the visitor glides in. Any key or click moves on. */
function Welcome({ count, onDone }: { count: number; onDone: () => void }) {
  const [line, setLine] = useState(0)
  const ready = useStage((s) => s.ready)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    // Starts with the picture, but never waits for ever.
    const timers = ready ? [window.setTimeout(() => setLine(1), 500), window.setTimeout(() => setLine(2), 2500), window.setTimeout(() => done.current(), 4500)] : [window.setTimeout(() => done.current(), 9000)]
    return () => timers.forEach(window.clearTimeout)
  }, [ready])
  useEffect(() => {
    const skip = (e: KeyboardEvent | PointerEvent) => {
      if ('key' in e) {
        if (['Tab', 'Shift', 'Escape'].includes(e.key)) return
        // This key only ends the welcome; it mustn't also open a film.
        if (['Enter', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) e.preventDefault()
      }
      done.current()
    }
    window.addEventListener('keydown', skip)
    window.addEventListener('pointerdown', skip)
    return () => {
      window.removeEventListener('keydown', skip)
      window.removeEventListener('pointerdown', skip)
    }
  }, [])
  return (
    <div aria-hidden="true" className="absolute inset-0 grid place-items-center px-6 text-center text-white">
      {line === 1 && <p className="max-w-4xl animate-rise font-sora text-4xl font-extrabold leading-tight [text-shadow:0_4px_40px_rgba(10,4,32,0.9)] sm:text-7xl">Welcome to Raj Mahal Talkies</p>}
      {line === 2 && (
        <p className="max-w-3xl animate-rise font-sora text-3xl font-bold leading-tight [text-shadow:0_4px_40px_rgba(10,4,32,0.9)] sm:text-6xl">
          {count} films trending.
          <br />
          Every seat in 3D.
        </p>
      )}
    </div>
  )
}

/** What floats over the 3D hall. */
function Over3D({ lobby, film, onOpen, onTrailers }: { lobby: LobbyState; film: string | null; onOpen: (m: Movie) => void; onTrailers: (m: Movie) => void }) {
  const calm = useReducedMotion()
  const back = useBack()
  // The film chosen on the trending screen, or named in the address, comes in first.
  const start = useRef(film)
  const travel = useTravel()
  const navigate = useNavigate()
  const leave = () => void navigate('/')
  const [welcome, setWelcome] = useState(() => !hall.introDone && !calm)
  const audioOn = useAura((s) => s.audioOn)
  const leaving = useStage((s) => s.leaving)
  const at = useHall((s) => s.at)
  const menu = useHall((s) => s.menu)
  const [auto, setAuto] = useSaved('auto', LOBBY.autoChange)
  // Read out only what the visitor asked for, not every film that comes by itself.
  const [asked, setAsked] = useState(true)
  const { shown, key, look, searching, section } = lobby
  const closeMenu = () => hall.set({ menu: false })

  useEffect(() => {
    if (welcome) return
    hall.introDone = true
    hall.set({ open: true })
  }, [welcome])

  // A new group of films: the hall changes its light and its posters.
  const before = useRef('')
  useEffect(() => {
    if (!key) {
      if (searching) hall.set({ key: '', over: null })
      return
    }
    const s = hall.get()
    const same = s.key === key
    const wanted = start.current ? shown.findIndex((m) => m.id === start.current) : -1
    if (wanted >= 0) start.current = null
    hall.set({ key, films: shown, look: searching ? 'featured' : look, at: wanted >= 0 ? wanted : same ? Math.min(s.at, shown.length - 1) : 0, over: null, picked: null })
    if (before.current && before.current !== key) cinemaSound.sweep()
    before.current = key
    // `key` stands for the films and the look.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  useEffect(() => {
    hall.set({ picked: null, over: null })
    return () => hall.set({ picked: null, over: null, open: false, menu: false })
  }, [])

  useEffect(() => {
    cinemaSound.room(audioOn)
    return () => cinemaSound.room(false)
  }, [audioOn])

  const movie = shown[Math.min(at, shown.length - 1)] as Movie | undefined

  const turn = (by: number) => {
    const n = shown.length
    if (!n || hall.get().picked) return
    setAsked(true)
    hall.set({ at: (((hall.get().at + by) % n) + n) % n })
    cinemaSound.tick()
  }
  const change = (by: number) => {
    const i = lobby.sections.findIndex((s) => s.id === look)
    lobby.clear()
    lobby.setLook(lobby.sections[(i + by + lobby.sections.length) % lobby.sections.length].id)
  }
  const open = (m: Movie) => {
    if (hall.get().picked) return
    // Its poster flies to the visitor first.
    const i = shown.findIndex((x) => x.id === m.id)
    hall.set({ picked: m.id, at: i < 0 ? hall.get().at : i })
    cinemaSound.choose()
    onOpen(m)
  }
  const latest = useRef({ turn, change, open, movie, shown, welcome })
  latest.current = { turn, change, open, movie, shown, welcome }
  useEffect(
    () =>
      listen({
        turn: (by) => latest.current.turn(by),
        pick: (id) => {
          const m = latest.current.shown.find((x) => x.id === id)
          if (m) latest.current.open(m)
        },
      }),
    [],
  )
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const l = latest.current
      if (l.welcome || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return
      const el = e.target as HTMLElement
      if (el.closest?.('input, select, textarea')) return
      if (e.key === 'ArrowRight') l.turn(1)
      else if (e.key === 'ArrowLeft') l.turn(-1)
      else if (e.key === 'ArrowDown') l.change(1)
      else if (e.key === 'ArrowUp') l.change(-1)
      else if (e.key === 'Enter' && l.movie && !el.closest?.('button, a')) l.open(l.movie)
      else if (e.key.toLowerCase() === 'm') hall.set({ menu: true })
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // The next film comes by itself, unless the visitor is busy with this one.
  const many = shown.length > 1
  useEffect(() => {
    if (!auto || calm || welcome || !many) return
    let stayed = 0
    let quiet = LOBBY.secondsAfterTouch
    const touched = () => void (quiet = 0)
    const signs = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    signs.forEach((s) => window.addEventListener(s, touched, { passive: true }))
    const off = hall.watch((now, was) => void (now.at !== was.at && (stayed = 0)))
    const t = window.setInterval(() => {
      const s = hall.get()
      const busy = document.hidden || s.over || s.picked || s.menu || document.querySelector('dialog[open]') || document.activeElement?.closest('[data-film-bar]')
      if (busy) return
      stayed++
      quiet++
      if (stayed < LOBBY.secondsPerFilm || quiet < LOBBY.secondsAfterTouch) return
      setAsked(false)
      hall.set({ at: (s.at + 1) % s.films.length })
    }, 1000)
    return () => {
      window.clearInterval(t)
      signs.forEach((s) => window.removeEventListener(s, touched))
      off()
    }
  }, [auto, calm, welcome, many, key])

  const book = () => {
    if (movie) Object.assign(wish, { film: movie.id, open: true, book: true })
    travel('/cinema/city')
  }

  return (
    <main className="pointer-events-none absolute inset-0 flex flex-col justify-between px-3 pb-3 pt-18 sm:px-8 sm:pb-5 sm:pt-21">
      <h1 className="sr-only">Welcome to Raj Mahal Talkies</h1>
      {welcome ? (
        <Welcome count={shown.length} onDone={() => setWelcome(false)} />
      ) : (
        <>
          <div className={`pointer-events-auto self-start animate-rise transition-opacity duration-300 ${leaving ? 'opacity-0' : ''}`}>
            <button type="button" onClick={back} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-[#120a33]/70 px-4 text-[15px] font-semibold text-white backdrop-blur-xl transition hover:border-sun hover:text-sun">
              <LayoutGrid className="h-[18px] w-[18px]" aria-hidden="true" />
              Back to gallery
            </button>
          </div>
          <section
            aria-label="Film in front"
            data-film-bar
            className={`pointer-events-auto mx-auto mt-auto flex w-full max-w-5xl animate-rise items-center gap-3 rounded-[28px] border border-white/15 bg-[#120a33]/72 p-3 text-white backdrop-blur-xl transition-opacity duration-300 max-sm:items-start sm:gap-5 sm:px-5 short:items-center short:py-1.5 ${leaving ? 'opacity-0' : ''}`}
          >
            {movie ? (
              <>
                {many && (
                  <button type="button" onClick={() => turn(-1)} aria-label="Previous film" className={round}>
                    <ChevronLeft className="h-6 w-6" aria-hidden="true" />
                    <Tip>Previous film (←)</Tip>
                  </button>
                )}
                <div className="flex min-w-0 flex-1 flex-col items-center gap-3 lg:flex-row lg:gap-6 short:flex-row">
                  <div key={movie.id} className="w-full min-w-0 flex-1 animate-rise max-lg:text-center short:text-left">
                    <h2 className="line-clamp-2 font-sora text-xl font-extrabold leading-tight sm:truncate sm:text-2xl short:truncate">{movie.title}</h2>
                    <p className="mt-1 line-clamp-2 text-[15px] leading-snug text-white/85 short:hidden">{movie.summary || movie.tagline}</p>
                  </div>
                  <div className="flex shrink-0 items-center justify-center gap-4 whitespace-nowrap sm:gap-5">
                    <p className="font-sora text-[15px] font-semibold tabular-nums text-white/85">
                      <span className="sr-only">Film </span>
                      <span className="text-lg text-white">{two(at + 1)}</span>
                      <span aria-hidden="true"> / </span>
                      <span className="sr-only"> of </span>
                      {two(shown.length)}
                    </p>
                    <button type="button" onClick={() => open(movie)} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-sun px-5 font-bold text-navy transition hover:bg-white sm:px-6">
                      Explore movie
                      <ArrowRight className="h-[18px] w-[18px]" strokeWidth={3} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                {many && (
                  <button type="button" onClick={() => turn(1)} aria-label="Next film" className={round}>
                    <ChevronRight className="h-6 w-6" aria-hidden="true" />
                    <Tip>Next film (→)</Tip>
                  </button>
                )}
              </>
            ) : (
              <div className="w-full py-2 text-center">
                <h2 className="font-sora text-xl font-bold">{searching ? 'No film matches that' : 'Bringing in the films…'}</h2>
                {searching && (
                  <button type="button" onClick={lobby.clear} className={`${btn.primary} mt-3`}>
                    Clear search and filters
                  </button>
                )}
              </div>
            )}
          </section>
          {menu && (
            <LobbyMenu
              lobby={lobby}
              movie={movie}
              onClose={closeMenu}
              onShow={(i) => {
                setAsked(true)
                hall.set({ at: i })
              }}
              onOpen={open}
              onBook={book}
              onTrailer={() => movie && onTrailers(movie)}
              auto={auto}
              onAuto={setAuto}
              onLeave={leave}
            />
          )}
                    <p role="status" className="sr-only">
            {movie && asked ? `${searching ? 'Search results' : section.label}, film ${at + 1} of ${shown.length}: ${movie.title}` : ''}
          </p>
        </>
      )}
    </main>
  )
}

/** The cinema's lobby: the 3D hall with its panels, or the same thing as a plain page. */
export default function Lobby() {
  const threeD = use3D()
  const travel = useTravel()
  const navigate = useNavigate()
  const location = useLocation()
  const lobby = useLobby()
  const [trailers, setTrailers] = useState<Movie[] | null>(null)
  // Without a film in the address the hall shows its trending films first; with one, its one-poster view.
  const film = useSearchParams()[0].get('film')
  const trending = lobby.sections.find((s) => s.id === 'trending')?.films ?? []

  // A film named in the address opens on a group it belongs to: the one already showing if it is
  // there (switching then would lose it), otherwise trending, otherwise any.
  const placed = useRef(false)
  useEffect(() => {
    if (!film || placed.current || !lobby.films.length) return
    placed.current = true
    const has = (id: string) => lobby.sections.find((s) => s.id === id && s.films.some((m) => m.id === film))
    const home = has(lobby.look) ?? has('trending') ?? lobby.sections.find((s) => s.films.some((m) => m.id === film))
    if (home && home.id !== lobby.look) {
      lobby.clear()
      lobby.setLook(home.id)
    }
  }, [film, lobby])

  // From the gallery into the hall, on that film and among the same films.
  const enterHall = (m: Movie, look: Look) => {
    lobby.clear()
    lobby.setLook(look)
    const set = lobby.sections.find((s) => s.id === look)?.films ?? trending
    hall.set({ at: Math.max(0, set.findIndex((x) => x.id === m.id)) })
    placed.current = true
    void navigate(`/cinema?film=${encodeURIComponent(m.id)}`, { state: { from: '/cinema' } })
  }

  useEffect(() => void (wish.open = false), [])

  // Every film in the lobby plays somewhere on the hall's walls and floor, in the gallery and in the one-poster view alike.
  useEffect(() => void gallery.set({ pool: poolOf(lobby.sections) }), [lobby.sections])

  // In the one-poster view, a film clicked on the walls comes onto the stage, from its own group if it is not in this one.
  const show = (m: Movie) => {
    const s = hall.get()
    if (s.picked || stage.get().leaving) return
    cinemaSound.tick()
    const i = lobby.shown.findIndex((x) => x.id === m.id)
    if (i >= 0) return void hall.set({ at: i, over: null })
    lobby.clear()
    lobby.setLook(lookFor(m, lobby.sections))
    placed.current = true
    void navigate(`/cinema?film=${encodeURIComponent(m.id)}`, { replace: true, state: location.state })
  }
  const latestShow = useRef(show)
  latestShow.current = show
  useEffect(() => {
    gallery.acts.show = (m) => latestShow.current(m)
    return () => void (gallery.acts.show = () => {})
  }, [])

  // Never leave the curtain down if the 3D is slow to arrive.
  useEffect(() => {
    const t = window.setTimeout(() => auraStore.set({ curtain: false }), threeD ? 5000 : 0)
    return () => window.clearTimeout(t)
  }, [threeD])

  // The city is asked every time, starting on the one chosen last; then comes the film's own page.
  const open = (m: Movie) => {
    wish.film = m.id
    Object.assign(wish, { open: true, book: false })
    travel('/cinema/city', 1000)
  }
  const films = lobby.shown.some((m) => m.trailers.length) ? lobby.shown : lobby.films
  return (
    <>
      {!threeD ? (
        <LobbyPlain lobby={lobby} onOpen={open} onTrailers={() => setTrailers(films)} />
      ) : film ? (
        <Over3D key={film} lobby={lobby} film={film} onOpen={open} onTrailers={(m) => setTrailers([m])} />
      ) : (
        <Gallery lobby={lobby} onPick={enterHall} onTrailer={(m) => setTrailers([m])} />
      )}
      {trailers && <TrailerDialog movies={trailers} onClose={() => setTrailers(null)} />}
    </>
  )
}
