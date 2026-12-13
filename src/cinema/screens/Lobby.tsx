import { ArrowRight, ChevronLeft, ChevronRight, Play, Star } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Movie } from '../../data/cinema/types'
import { useReducedMotion } from '../../hooks/useDeviceTier'
import { auraStore, useAura } from '../../store/useAuraStore'
import Finder from '../lobby/Finder'
import { hall, useHall } from '../lobby/hall'
import LobbyPlain from '../lobby/LobbyPlain'
import { cinemaSound } from '../lobby/sound'
import { useLobby, type LobbyState } from '../lobby/useLobby'
import { use3D, useTravel } from '../nav'
import { readSaved } from '../saved'
import ControlsHint from '../ui/ControlsHint'
import { btn, longDate, runtime } from '../ui/kit'
import TrailerDialog from '../ui/TrailerDialog'
import { listen, useStage, wish } from '../world/stage'

const onDark = 'border border-white/20 bg-[#120a33]/80 text-white backdrop-blur-xl'
const round =
  'pointer-events-auto grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/30 bg-white/10 text-white transition hover:border-sun hover:bg-sun hover:text-navy'

/** "Welcome to Raj Mahal Talkies", then what is inside, while the visitor glides in. Any key or click moves on. */
function Welcome({ onDone }: { onDone: () => void }) {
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
          Six films.
          <br />
          Every seat in 3D.
        </p>
      )}
    </div>
  )
}

/** What floats over the 3D hall. */
function Over3D({ lobby, onOpen, onTrailers }: { lobby: LobbyState; onOpen: (m: Movie) => void; onTrailers: () => void }) {
  const calm = useReducedMotion()
  const travel = useTravel()
  const [welcome, setWelcome] = useState(() => !hall.introDone && !calm)
  const audioOn = useAura((s) => s.audioOn)
  const leaving = useStage((s) => s.leaving)
  const at = useHall((s) => s.at)
  const over = useHall((s) => s.over)
  const { shown, key, look, searching, section } = lobby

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
    hall.set({ key, films: shown, look: searching ? 'featured' : look, at: same ? Math.min(s.at, shown.length - 1) : 0, over: null, picked: null })
    if (before.current && before.current !== key) cinemaSound.sweep()
    before.current = key
    // `key` stands for the films and the look.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  useEffect(() => {
    hall.set({ picked: null, over: null })
    return () => hall.set({ picked: null, over: null, open: false })
  }, [])

  useEffect(() => {
    cinemaSound.room(audioOn)
    return () => cinemaSound.room(false)
  }, [audioOn])

  const front = shown[Math.min(at, shown.length - 1)] as Movie | undefined
  const movie = shown.find((m) => m.id === over) ?? front

  const turn = (by: number) => {
    const n = shown.length
    if (!n || hall.get().picked) return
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
  const latest = useRef({ turn, change, open, front, shown, welcome })
  latest.current = { turn, change, open, front, shown, welcome }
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
      else if (e.key === 'Enter' && l.front && !el.closest?.('button, a')) l.open(l.front)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <main className="pointer-events-none absolute inset-0 flex flex-col justify-between px-3 pb-3 pt-18 sm:px-8 sm:pb-5 sm:pt-21">
      <h1 className="sr-only">Welcome to Raj Mahal Talkies</h1>
      {welcome ? (
        <Welcome onDone={() => setWelcome(false)} />
      ) : (
        <>
          <div className="pointer-events-auto mx-auto animate-rise lg:hidden short:hidden">
            <Finder lobby={lobby} dark />
          </div>

          <div className={`mx-auto mt-auto flex w-full max-w-7xl animate-rise flex-col items-center gap-2.5 transition-opacity duration-300 ${leaving ? 'opacity-0' : ''}`}>
            <div className="pointer-events-none flex w-full items-center justify-center gap-2 lg:justify-between short:justify-between">
              <div role="group" aria-label="Section" className={`${onDark} pointer-events-auto flex max-w-full overflow-x-auto rounded-full p-1 [scrollbar-width:none]`}>
                {lobby.sections.map((s) => {
                  const on = !searching && s.id === look
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        lobby.clear()
                        lobby.setLook(s.id)
                      }}
                      className={`min-h-11 shrink-0 rounded-full px-2 text-sm font-semibold tracking-tight transition sm:px-5 sm:text-[15px] sm:tracking-normal short:px-3 ${on ? 'bg-sun text-navy' : 'hover:text-sun'}`}
                    >
                      {s.label}
                    </button>
                  )
                })}
              </div>
              <div className="pointer-events-auto max-lg:hidden short:block short:[&_label:has(select)]:hidden">
                <Finder lobby={lobby} dark />
              </div>
            </div>

            <section aria-label="Film in front" className={`${onDark} pointer-events-auto flex w-full items-center gap-2 rounded-[28px] p-3 sm:gap-5 sm:px-5 short:py-1.5`}>
              {movie ? (
                <>
                  <button type="button" onClick={() => turn(-1)} aria-label="Previous film" className={`${round} max-sm:self-start`}>
                    <ChevronLeft className="h-6 w-6" aria-hidden="true" />
                  </button>
                  <div className="flex min-w-0 flex-1 flex-col items-center gap-2.5 lg:flex-row lg:gap-6 short:flex-row">
                    <div className="w-full min-w-0 flex-1 max-lg:text-center">
                      <h2 className="truncate font-sora text-xl font-extrabold leading-tight sm:text-2xl">{movie.title}</h2>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-sm text-white/85 max-lg:justify-center sm:text-[15px]">
                        {movie.status === 'upcoming' && <span className="rounded-full bg-sun px-2.5 py-0.5 text-sm font-bold text-navy">In cinemas {longDate(movie.releaseDate)}</span>}
                        {movie.votes > 0 && (
                          <span className="flex items-center gap-1 font-semibold text-white">
                            <Star className="h-4 w-4 fill-sun text-sun" aria-hidden="true" />
                            {movie.rating.toFixed(1)}/10
                          </span>
                        )}
                        {movie.durationMin > 0 && <span className="max-sm:hidden">{runtime(movie.durationMin)}</span>}
                        <span className="max-sm:hidden">{movie.genres.slice(0, 2).join(', ')}</span>
                      </p>
                      <p className="mt-1 line-clamp-1 text-[15px] text-white/85 max-sm:hidden short:hidden">{movie.summary}</p>
                    </div>
                    <div className="flex shrink-0 justify-center gap-2 max-sm:-mx-14">
                      <button type="button" onClick={() => open(movie)} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-sun px-4 font-bold text-navy transition hover:bg-white max-sm:text-[15px] sm:px-5">
                        See this film
                        <ArrowRight className="h-[18px] w-[18px]" strokeWidth={3} aria-hidden="true" />
                      </button>
                      <button type="button" onClick={() => {
                          wish.open = false
                          travel('/cinema/city')
                        }} className={`${btn.primary} px-4! max-sm:text-[15px] sm:px-5!`}>
                        Book Ticket Now
                      </button>
                      <button type="button" onClick={onTrailers} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/30 px-4 font-semibold transition hover:border-sun hover:text-sun max-sm:hidden short:hidden">
                        <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                        Watch trailers
                      </button>
                    </div>
                  </div>
                  <button type="button" onClick={() => turn(1)} aria-label="Next film" className={`${round} max-sm:self-start`}>
                    <ChevronRight className="h-6 w-6" aria-hidden="true" />
                  </button>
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
            <ControlsHint />
          </div>
          {/* Only what the visitor chose, not every poster the mouse passes over. */}
          <p role="status" className="sr-only">
            {front ? `${searching ? 'Search results' : section.label}, film ${at + 1} of ${shown.length}: ${front.title}` : ''}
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
  const lobby = useLobby()
  const [trailers, setTrailers] = useState(false)

  useEffect(() => void (wish.open = false), [])

  // Never leave the curtain down if the 3D is slow to arrive.
  useEffect(() => {
    const t = window.setTimeout(() => auraStore.set({ curtain: false }), threeD ? 5000 : 0)
    return () => window.clearTimeout(t)
  }, [threeD])

  // On to the film's own page. Without a city yet, that is asked first.
  const open = (m: Movie) => {
    wish.film = m.id
    const city = readSaved<string | null>('city', null)
    wish.open = !city
    travel(city ? `/cinema/${city}/movie/${m.id}` : '/cinema/city', 1000)
  }
  const onTrailers = () => setTrailers(true)
  const films = lobby.shown.some((m) => m.trailers.length) ? lobby.shown : lobby.films
  return (
    <>
      {threeD ? <Over3D lobby={lobby} onOpen={open} onTrailers={onTrailers} /> : <LobbyPlain lobby={lobby} onOpen={open} onTrailers={onTrailers} />}
      {trailers && films.length > 0 && <TrailerDialog movies={films} onClose={() => setTrailers(false)} />}
    </>
  )
}
