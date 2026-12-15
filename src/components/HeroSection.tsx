import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { enterWalk, useAura } from '../store/useAuraStore'
import CategoryNav from './CategoryNav'

export default function HeroSection({ reducedMotion }: { reducedMotion: boolean }) {
  const phase = useAura((s) => s.phase)
  const mode = useAura((s) => s.mode)
  const has3D = useAura((s) => s.has3D)
  const root = useRef<HTMLDivElement>(null)
  const hidden = mode === 'walk' || phase === 'moving' || phase === 'focused'
  const isIntro = phase === 'intro'

  // One orchestrated entrance, timed with the camera sweep.
  useEffect(() => {
    if (!isIntro || reducedMotion || !root.current) return
    const ctx = gsap.context(() => {
      gsap.from('[data-reveal]', { y: 28, opacity: 0, duration: 1.1, ease: 'power3.out', stagger: 0.12, delay: 1.2 })
    }, root)
    return () => ctx.revert()
  }, [isIntro, reducedMotion])

  return (
    <div
      ref={root}
      inert={hidden}
      className={`pointer-events-none absolute inset-0 z-20 flex flex-col justify-end gap-6 px-4 pb-4 pt-24 squat:gap-4 squat:pb-3 short:gap-3 short:pb-3 short:pt-16 transition duration-500 md:px-10 md:pb-8 md:landscape:justify-between ${
        hidden ? '-translate-x-6 opacity-0' : 'opacity-100'
      }`}
    >
      <div className="pointer-events-auto w-full max-w-[36rem] md:landscape:my-auto">
        <h1 data-reveal className="text-balance font-display text-[2rem] font-extrabold leading-[1.08] tracking-[-0.03em] text-ivory squat:text-[1.65rem] sm:text-5xl short:text-[1.75rem] xl:text-[3.6rem]">
          Your One-Stop Destination for Every Experience.
        </h1>
        <p data-reveal className="mt-4 max-w-[30rem] text-base squat:hidden short:hidden leading-relaxed text-ivory/90 sm:text-lg">
          Explore a living 3D city. Discover flights, hotels, movies, trains, buses and events. Experience your choices before you book.
        </p>
        {has3D && (
          <button
            data-reveal
            type="button"
            onClick={enterWalk}
            className="mt-6 min-h-13 rounded-full squat:mt-4 squat:min-h-12 short:mt-3 short:min-h-11 bg-gold px-7 font-display text-base font-bold text-umber shadow-[0_0_40px_-6px_color-mix(in_srgb,var(--color-gold)_60%,transparent)] transition hover:bg-gold-bright"
          >
            EXPLORE THE CITY
          </button>
        )}
      </div>
      <div data-reveal className="pointer-events-auto">
        <CategoryNav bar />
      </div>
    </div>
  )
}
