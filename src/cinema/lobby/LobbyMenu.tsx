import { ArrowRight, Play, Star, Store, Ticket, X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import type { Movie } from '../../data/cinema/types'
import { auraStore, useAura } from '../../store/useAuraStore'
import { writeSaved } from '../saved'
import ControlsHint from '../ui/ControlsHint'
import { longDate, runtime } from '../ui/kit'
import Finder from './Finder'
import { useHall } from './hall'
import type { LobbyState } from './useLobby'

const row = 'flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-left font-semibold transition hover:bg-white/10'

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-white/15 pb-5 pt-4">
      <h3 className="font-sora text-lg font-bold">{title}</h3>
      <div className="mt-2.5">{children}</div>
    </section>
  )
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className={`${row} justify-between`}>
      {label}
      <span aria-hidden="true" className={`relative h-7 w-12 shrink-0 rounded-full border transition ${on ? 'border-sun bg-sun' : 'border-white/50 bg-white/10'}`}>
        <span className={`absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full transition-all ${on ? 'left-6 bg-navy' : 'left-0.5 bg-white'}`} />
      </span>
    </button>
  )
}

export interface MenuProps {
  lobby: LobbyState
  movie: Movie | undefined
  onClose: () => void
  onShow: (index: number) => void
  onOpen: (m: Movie) => void
  onBook: () => void
  onTrailer: () => void
  auto: boolean
  onAuto: (on: boolean) => void
  onLeave: () => void
}

/** Everything that isn't needed all the time: about the film, finding another, and settings. Slides in beside the poster. */
export default function LobbyMenu({ lobby, movie, onClose, onShow, onOpen, onBook, onTrailer, auto, onAuto, onLeave }: MenuProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const at = useHall((s) => s.at)
  const sound = useAura((s) => s.audioOn)
  const { sections, look, searching, shown } = lobby
  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
    return () => el?.close()
  }, [])
  // Anything that leads elsewhere closes the menu first.
  const then = (go: () => void) => () => {
    onClose()
    go()
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className="cinema pointer-events-auto m-0 ml-auto h-dvh [scrollbar-color:rgba(255,255,255,0.35)_transparent] max-h-none w-full max-w-[26rem] animate-drawer overflow-y-auto overscroll-contain bg-[#120a33]/92 p-0 font-inter text-white backdrop-blur-xl backdrop:bg-[#0a0420]/35 sm:border-l sm:border-white/20"
    >
      <div className="px-4 pb-6 sm:px-5">
        <div className="sticky top-0 z-20 -mx-4 flex items-center justify-between bg-[#120a33] px-4 py-3 sm:-mx-5 sm:px-5">
          <h2 id={id} className="font-sora text-2xl font-bold">
            Menu
          </h2>
          <button type="button" onClick={onClose} aria-label="Close menu" className="grid h-11 w-11 place-items-center rounded-full bg-white/10 transition hover:bg-sun hover:text-navy">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <section className="pb-5 pt-1">
          <h3 className="sr-only">Films</h3>
          <div className="[&_[role=search]]:justify-start [&_[role=search]>div]:w-full [&_input]:w-full! [&_label:has(select)]:flex-1 [&_select]:w-full!">
            <Finder lobby={lobby} dark />
          </div>
          <div role="group" aria-label="Section" className="mt-3 grid grid-cols-2 gap-2">
            {sections.map((s) => {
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
                  className={`min-h-11 rounded-full border px-3 text-[15px] font-semibold transition ${on ? 'border-sun bg-sun text-navy' : 'border-white/25 hover:border-sun hover:text-sun'}`}
                >
                  {s.label}
                </button>
              )
            })}
          </div>
          {shown.length ? (
            <ol aria-label={searching ? 'Films found' : lobby.section.label} className="mt-3">
              {shown.map((m, i) => (
                <li key={m.id}>
                  <button type="button" aria-current={i === at ? 'true' : undefined} onClick={then(() => onShow(i))} className={`${row} min-h-11! py-1.5 ${i === at ? 'bg-white/10 text-sun' : ''}`}>
                    <span className="min-w-0 flex-1 truncate">{m.title}</span>
                    {m.status === 'upcoming' && <span className="shrink-0 text-sm font-medium text-white/75">{longDate(m.releaseDate).replace(/ \d{4}$/, '')}</span>}
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            searching && (
              <div className="mt-4">
                <p className="text-white/85">No film matches that.</p>
                <button type="button" onClick={lobby.clear} className="mt-2 min-h-11 rounded-full bg-sun px-5 font-bold text-navy transition hover:bg-white">
                  Clear search and filters
                </button>
              </div>
            )
          )}
        </section>

        {movie && (
          <Group title={movie.title}>
            <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-[15px] [&_dt]:text-white/75">
              {movie.votes > 0 && (
                <>
                  <dt>Rating</dt>
                  <dd className="flex items-center gap-1.5 font-semibold">
                    <Star className="h-4 w-4 fill-sun text-sun" aria-hidden="true" />
                    {movie.rating.toFixed(1)}/10
                  </dd>
                </>
              )}
              <dt>{movie.status === 'upcoming' ? 'In cinemas' : 'Released'}</dt>
              <dd className="font-semibold">{longDate(movie.releaseDate)}</dd>
              {movie.durationMin > 0 && (
                <>
                  <dt>Length</dt>
                  <dd className="font-semibold">{runtime(movie.durationMin)}</dd>
                </>
              )}
              <dt>Language</dt>
              <dd className="font-semibold">{movie.languages.join(', ')}</dd>
              <dt>Genre</dt>
              <dd className="font-semibold">{movie.genres.join(', ')}</dd>
              <dt>Formats</dt>
              <dd className="font-semibold">{movie.formats.join(', ')}</dd>
            </dl>
            <div className="-mx-3 mt-3">
              <button type="button" onClick={then(() => onOpen(movie))} className={row}>
                <ArrowRight className="h-5 w-5 text-sun" aria-hidden="true" />
                Explore this movie
              </button>
              <button type="button" onClick={then(onTrailer)} className={row}>
                <Play className="h-5 w-5 text-sun" aria-hidden="true" />
                {movie.trailers.length ? `Watch the ${movie.trailers[0].kind ?? 'trailer'}` : 'Trailer not out yet'}
              </button>
              <button type="button" onClick={then(onBook)} className={row}>
                <Ticket className="h-5 w-5 text-sun" aria-hidden="true" />
                Book tickets
              </button>
            </div>
          </Group>
        )}

        <Group title="Settings">
          <div className="-mx-3">
            <Switch label="Change films automatically" on={auto} onChange={onAuto} />
            <Switch label="Sound" on={sound} onChange={(on) => auraStore.set({ audioOn: on })} />
            <Switch
              label="Simple view, without 3D"
              on={false}
              onChange={() => {
                onClose()
                auraStore.set({ simple: true, curtain: false })
                writeSaved('simple', true)
              }}
            />
            <button type="button" onClick={then(onLeave)} className={row}>
              <Store className="h-5 w-5 text-sun" aria-hidden="true" />
              Back to city
            </button>
          </div>
        </Group>
        <ControlsHint />
      </div>
    </dialog>
  )
}
