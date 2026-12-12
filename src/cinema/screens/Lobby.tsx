import { ArrowRight, Play, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from '../../hooks/useDeviceTier'
import { auraStore } from '../../store/useAuraStore'
import { lobbyLive } from '../lobby/lobbyLive'
import { use3D, useTravel } from '../nav'
import { useMovies } from '../queries'
import ControlsHint from '../ui/ControlsHint'
import TrailerDialog from '../ui/TrailerDialog'
import { btn } from '../ui/kit'
import { listen, wish } from '../world/stage'

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six']

/** What floats over the 3D lobby: the welcome panel and how to move around. */
export default function Lobby() {
  const has3D = use3D()
  const reducedMotion = useReducedMotion()
  const go = useTravel()
  const movies = (useMovies().data ?? []).filter((m) => m.status === 'now')
  const [trailers, setTrailers] = useState(false)
  const [open, setOpen] = useState(() => lobbyLive.introDone || !has3D || reducedMotion)

  useEffect(() => {
    if (open) return
    const t = window.setTimeout(() => setOpen(true), 2500)
    return () => window.clearTimeout(t)
  }, [open])

  // Never leave the curtain down if the 3D is slow to arrive.
  useEffect(() => {
    const t = window.setTimeout(() => auraStore.set({ curtain: false }), has3D ? 5000 : 0)
    return () => window.clearTimeout(t)
  }, [has3D])

  const films = movies.slice(0, 6)

  // A poster was clicked: remember the film, so the gallery opens on it once a city is chosen.
  const latest = useRef(go)
  latest.current = go
  useEffect(
    () =>
      listen({
        pick: (id) => {
          wish.film = id
          latest.current('/cinema/city')
        },
      }),
    [],
  )

  return (
    <main className="pointer-events-none absolute inset-0 flex flex-col justify-end">
      {!has3D && (
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-white to-lav-2">
          <div className="mx-auto mt-32 grid max-w-6xl grid-cols-3 gap-3 px-6 sm:mt-44 sm:grid-cols-6 sm:gap-5">
            {films.map((m) => (
              <img key={m.id} src={m.posterUrl} alt="" className="aspect-[2/3] w-full rounded-card object-cover shadow-soft" />
            ))}
          </div>
        </div>
      )}

      <p
        role="status"
        className="absolute left-1/2 top-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-lav-2 bg-white/90 px-4 py-2 text-sm font-medium text-navy shadow-soft backdrop-blur-md sm:top-24"
      >
        <Sparkles className="h-4 w-4 text-grape" aria-hidden="true" />
        You entered the cinema lobby
      </p>

      <div className="flex flex-col items-center gap-4 px-4 pb-5 sm:pb-8">
        {open && (
          <section
            aria-labelledby="lobby-title"
            className="pointer-events-auto w-full max-w-2xl animate-rise rounded-[28px] border border-white bg-white/85 p-6 text-center shadow-soft backdrop-blur-xl sm:p-8"
          >
            <p className="text-[15px] font-semibold text-grape-dark">WELCOME TO RAJ MAHAL TALKIES</p>
            <h1 id="lobby-title" className="mt-1.5 font-sora text-3xl font-extrabold leading-tight sm:text-[2.6rem]">
              {films.length ? WORDS[films.length] : 'Great'} films. Every seat in 3D.
            </h1>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => go('/cinema/city')} className={`${btn.primary} min-h-13 px-7 text-lg`}>
                Book Ticket Now
                <ArrowRight className="h-5 w-5 text-sun" strokeWidth={3} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => setTrailers(true)} className={`${btn.light} min-h-13 text-lg`}>
                <Play className="h-5 w-5 fill-grape text-grape" aria-hidden="true" />
                Watch trailers
              </button>
            </div>
          </section>
        )}
        {has3D && <ControlsHint />}
      </div>

      {trailers && films.length > 0 && <TrailerDialog movies={films} onClose={() => setTrailers(false)} />}
    </main>
  )
}
