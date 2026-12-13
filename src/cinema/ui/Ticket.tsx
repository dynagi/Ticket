import { gsap } from 'gsap'
import { ArrowRight } from 'lucide-react'
import { useRef, type Ref } from 'react'
import { useReducedMotion } from '../../hooks/useDeviceTier'
import type { Movie } from '../../data/cinema/types'
import { useEnter } from './enter'

/** The last thing on the page: a ticket for this film. Choosing a theatre tears off the stub. */
export default function Ticket({ movie, note, onBook, ref }: { movie: Movie; note: string; onBook: () => void; ref?: Ref<HTMLDivElement> }) {
  const root = useRef<HTMLElement>(null)
  const stub = useRef<HTMLDivElement>(null)
  const torn = useRef(false)
  const calm = useReducedMotion()
  useEnter(root, (t) => {
    t.from('[data-ticket]', { y: 120, rotate: -7, opacity: 0, duration: 0.9, ease: 'back.out(1.3)' })
  })
  const tear = () => {
    if (torn.current) return
    if (calm) return onBook()
    torn.current = true
    const side = window.matchMedia('(min-width: 640px)').matches
    gsap
      .timeline({ onComplete: onBook })
      .to(stub.current, { rotate: side ? 4 : 2, duration: 0.16, ease: 'power2.in' })
      .to(stub.current, { x: side ? 70 : 14, y: side ? 46 : 60, rotate: side ? 15 : 7, duration: 0.42, ease: 'power2.out' })
  }
  return (
    <section ref={root} aria-labelledby="book" className="mt-20 [filter:drop-shadow(0_30px_40px_rgba(20,8,70,0.28))]">
      <div ref={ref} data-ticket className="flex flex-col text-night sm:flex-row">
        <div className="ticket-main flex min-w-0 flex-1 items-center gap-5 rounded-t-[28px] bg-sun p-6 sm:gap-8 sm:rounded-l-[28px] sm:rounded-tr-none sm:p-8">
          <img src={movie.posterUrl} alt="" loading="lazy" className="w-20 shrink-0 -rotate-3 rounded-xl shadow-soft sm:w-28" />
          <div className="min-w-0">
            <h2 id="book" className="font-sora text-2xl font-extrabold leading-tight sm:text-4xl">
              Ready to watch {movie.title}?
            </h2>
            <p className="mt-2 text-lg">{note}</p>
          </div>
        </div>
        <div ref={stub} className="ticket-stub flex origin-top items-center justify-center rounded-b-[28px] border-dashed border-night/45 bg-sun p-6 max-sm:border-t-2 sm:origin-top-left sm:rounded-r-[28px] sm:rounded-bl-none sm:border-l-2 sm:px-10">
          <button
            type="button"
            onClick={tear}
            className="group inline-flex min-h-13 items-center gap-2 whitespace-nowrap rounded-full bg-night px-8 text-lg font-semibold text-white transition hover:bg-grape-dark focus-visible:outline-night!"
          >
            Choose theatre
            <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  )
}
