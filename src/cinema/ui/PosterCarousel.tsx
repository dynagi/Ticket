import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Movie } from '../../data/cinema/types'
import { useReducedMotion } from '../../hooks/useDeviceTier'

interface Props {
  movies: Movie[]
  at: number
  onChange: (index: number) => void
  onOpen: (movie: Movie) => void
  /** Play clips. Off on phones and tablets. */
  moving: boolean
}

const arrow =
  'absolute top-1/2 z-20 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full border border-lav-2 bg-white text-navy shadow-soft transition hover:border-grape hover:text-grape-dark disabled:opacity-40'

/** Posters on a curve, the chosen one in front. Turn it with the arrows, a drag or a swipe. */
export default function PosterCarousel({ movies, at, onChange, onOpen, moving }: Props) {
  const calm = useReducedMotion()
  const n = movies.length
  const [drag, setDrag] = useState<number | null>(null)
  const from = useRef({ x: 0, moved: false, down: false })
  const turn = (by: number) => onChange((((at + by) % n) + n) % n)
  const latest = useRef(turn)
  latest.current = turn

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      if (document.querySelector('dialog[open]') || (e.target as HTMLElement).closest?.('input, select, textarea')) return
      if (e.key === 'ArrowRight') latest.current(1)
      else if (e.key === 'ArrowLeft') latest.current(-1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // How many posters the pointer has dragged past.
  const step = (e: PointerEvent) => (from.current.x - e.clientX) / Math.min(230, window.innerWidth * 0.42)
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!from.current.down) return
    if (!from.current.moved && Math.abs(from.current.x - e.clientX) > 8) {
      from.current.moved = true
      // Only now, so that a plain click still reaches the poster under it.
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    if (from.current.moved) setDrag(Math.max(-2, Math.min(2, step(e))))
  }
  const onEnd = (e: PointerEvent) => {
    if (!from.current.down) return
    from.current.down = false
    if (from.current.moved && e.type !== 'pointercancel') {
      const d = step(e)
      turn(Math.abs(d) < 0.5 ? (Math.abs(d) > 0.18 ? Math.sign(d) : 0) : Math.round(Math.max(-2, Math.min(2, d))))
    }
    setDrag(null)
  }

  return (
    <div
      role="group"
      aria-roledescription="carousel"
      aria-label="Films now showing"
      className="relative -mx-4 h-[370px] touch-pan-y sm:mx-0 select-none overflow-x-clip perspective-[1200px] sm:h-[470px]"
      onPointerDown={(e) => {
        if (e.button === 0) from.current = { x: e.clientX, moved: false, down: true }
      }}
      onPointerMove={onMove}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
      onClickCapture={(e) => {
        // The end of a drag isn't a click.
        if (from.current.moved) {
          e.stopPropagation()
          from.current.moved = false
        }
      }}
    >
      <div aria-hidden="true" className="absolute inset-x-[12%] bottom-0 h-16 rounded-[50%] bg-grape/20 blur-2xl" />
      <div className="pointer-events-none absolute inset-0 transform-3d">
        {movies.map((m, i) => {
          const half = Math.floor((n - 1) / 2)
          const slot = ((i - at + half + n) % n) - half
          if (Math.abs(slot) > 3) return null
          const o = slot - (drag ?? 0)
          const far = Math.abs(o)
          const shown = far <= 2.5
          const centre = slot === 0
          return (
            <div
              key={m.id}
              className={`absolute left-1/2 top-3 -ml-[115px] h-[345px] w-[230px] transform-3d sm:-ml-[142px] sm:h-[426px] sm:w-[284px] ${
                drag === null && !calm ? 'transition-[transform,opacity] duration-500 ease-out' : ''
              }`}
              style={{
                transform: `translateX(${o * 92 - Math.sign(o) * Math.max(0, far - 1) * 10}%) translateZ(${-far * 130}px) rotateY(${Math.max(-2, Math.min(2, o)) * -24}deg)`,
                opacity: shown ? 1 : 0,
                zIndex: 10 - Math.round(far * 2),
              }}
              inert={!shown || Math.abs(slot) > 2}
            >
              <button
                type="button"
                onClick={() => (centre ? onOpen(m) : turn(slot))}
                aria-label={centre ? `${m.title}, view details` : `Show ${m.title}`}
                tabIndex={centre ? 0 : -1}
                className={`pointer-events-auto relative block h-full w-full overflow-hidden rounded-[26px] bg-lav-2 shadow-[0_40px_50px_-30px_rgba(40,20,110,0.7)] ${calm ? '' : 'animate-float'}`}
                style={{ animationDelay: `${-(i % 5) * 1.1}s` }}
              >
                <img src={m.posterUrl} alt="" draggable={false} className="h-full w-full object-cover" />
                {moving && m.clipUrl && Math.abs(slot) <= 1 && (
                  <video src={m.clipUrl} poster={m.posterUrl} muted loop autoPlay playsInline aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" />
                )}
                {!m.clipUrl && !calm && Math.abs(slot) <= 1 && (
                  <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1/3 animate-sheen bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                )}
              </button>
            </div>
          )
        })}
      </div>
      {n > 1 && (
        <>
          <button type="button" onClick={() => turn(-1)} aria-label="Previous film" className={`${arrow} left-3 sm:left-2`}>
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => turn(1)} aria-label="Next film" className={`${arrow} right-3 sm:right-2`}>
            <ChevronRight className="h-6 w-6" aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  )
}
