import { ArrowRight, Play, Star } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { Movie } from '../../data/cinema/types'
import { useReducedMotion } from '../../hooks/useDeviceTier'
import { savesData } from '../clips'
import { btn, longDate, Page } from '../ui/kit'
import Finder from './Finder'
import type { LobbyState } from './useLobby'

/** A film card whose poster comes alive while it is pointed at or has the keyboard. */
function Card({ movie, onOpen }: { movie: Movie; onOpen: (m: Movie) => void }) {
  const calm = useReducedMotion()
  const [alive, setAlive] = useState(false)
  const [playing, setPlaying] = useState(false)
  const moving = movie.clipUrl && !calm && !savesData()
  const stop = () => {
    setAlive(false)
    setPlaying(false)
  }
  return (
    <li className="perspective-[900px]">
      <button
        type="button"
        onClick={() => onOpen(movie)}
        onPointerEnter={() => setAlive(true)}
        onPointerLeave={stop}
        onFocus={() => setAlive(true)}
        onBlur={stop}
        className="group flex h-full w-full flex-col rounded-card border border-lav-2 bg-white p-2.5 text-left shadow-soft transition duration-300 hover:border-grape motion-safe:hover:-translate-y-2 sm:p-3"
      >
        <span className="relative block aspect-[2/3] w-full overflow-hidden rounded-2xl bg-lav-2">
          <img src={movie.posterUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
          {alive && moving && (
            <video
              src={movie.clipUrl!}
              muted
              loop
              autoPlay
              playsInline
              aria-hidden="true"
              onPlaying={() => setPlaying(true)}
              onError={() => setPlaying(false)}
              style={{ objectPosition: movie.clipFocus ? `${movie.clipFocus[0] * 100}% ${movie.clipFocus[1] * 100}%` : undefined }}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${playing ? 'opacity-100' : 'opacity-0'}`}
            />
          )}
        </span>
        <span className="block px-1.5 pb-1.5 pt-3">
          <span className="block font-sora text-[17px] font-bold leading-snug">{movie.title}</span>
          <span className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
            {movie.status === 'upcoming' ? (
              <>In cinemas {longDate(movie.releaseDate)}</>
            ) : movie.votes > 0 ? (
              <>
                <Star className="h-4 w-4 fill-sun text-sun" aria-hidden="true" />
                {movie.rating.toFixed(1)}
                <span className="sr-only">out of 10</span>
              </>
            ) : (
              'New'
            )}
          </span>
          <span className="mt-1 line-clamp-2 text-sm text-muted">{movie.summary}</span>
        </span>
      </button>
    </li>
  )
}

/** The lobby as a plain page: the same welcome, sections, search and living posters, without 3D. */
export default function LobbyPlain({ lobby, onOpen, onTrailers }: { lobby: LobbyState; onOpen: (m: Movie) => void; onTrailers: () => void }) {
  return (
    <div className="bg-gradient-to-b from-lav to-white to-[900px]">
      <Page>
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="font-sora text-4xl font-extrabold leading-tight sm:text-5xl">Welcome to Raj Mahal Talkies</h1>
          <p className="mt-3 text-lg text-muted">Six films. Every seat in 3D.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/cinema/city" state={{ from: '/cinema' }} className={btn.primary}>
              Book Ticket Now
              <ArrowRight className="h-5 w-5 text-sun" strokeWidth={3} aria-hidden="true" />
            </Link>
            <button type="button" onClick={onTrailers} className={btn.light}>
              <Play className="h-5 w-5 fill-grape text-grape" aria-hidden="true" />
              Watch trailers
            </button>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
          <div role="group" aria-label="Section" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-1">
            {lobby.sections.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={!lobby.searching && s.id === lobby.look}
                onClick={() => {
                  lobby.clear()
                  lobby.setLook(s.id)
                }}
                className={`min-h-11 shrink-0 rounded-full border px-5 text-[15px] font-semibold transition ${!lobby.searching && s.id === lobby.look ? 'border-grape bg-grape text-white' : 'border-lav-2 bg-white hover:border-grape'}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <Finder lobby={lobby} />
        </div>

        <div className="mt-6" aria-live="polite">
          <h2 className="font-sora text-2xl font-bold sm:text-3xl">
            {lobby.searching ? (lobby.shown.length ? `${lobby.shown.length === 1 ? 'One film' : `${lobby.shown.length} films`} found` : 'No film matches') : lobby.section.label}
          </h2>
          <p className="mt-1 text-muted">{lobby.searching ? (lobby.shown.length ? 'Choose one to see its page.' : 'Try another name, or clear the filters.') : lobby.section.note}</p>
        </div>
        {lobby.shown.length ? (
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-6">
            {lobby.shown.map((m) => (
              <Card key={m.id} movie={m} onOpen={onOpen} />
            ))}
          </ul>
        ) : (
          lobby.searching && (
            <button type="button" onClick={lobby.clear} className={`${btn.primary} mt-5`}>
              Clear search and filters
            </button>
          )
        )}
      </Page>
    </div>
  )
}
