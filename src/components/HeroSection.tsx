import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { enterWalk, useAura } from '../store/useAuraStore'
import SearchBar from './SearchBar'
import CategoryNav from './CategoryNav'
import FeatureIndicators from './FeatureIndicators'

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
      gsap.from('[data-reveal]', { y: 28, opacity: 0, duration: 1.1, ease: 'power3.out', stagger: 0.12, delay: 1.4 })
    }, root)
    return () => ctx.revert()
  }, [isIntro, reducedMotion])

  return (
    <div
      ref={root}
      inert={hidden}
      className={`pointer-events-none absolute inset-0 z-20 flex flex-col justify-end px-5 pb-5 pt-24 transition duration-500 md:px-12 lg:px-16 md:landscape:justify-center ${
        hidden ? '-translate-x-6 opacity-0' : 'opacity-100'
      }`}
    >
      <div className="pointer-events-auto w-full max-w-[34rem]">
        <h1
          data-reveal
          className="font-display text-[2.5rem] leading-[1.02] text-ivory [text-shadow:0_2px_24px_rgba(42,22,11,0.6)] sm:text-6xl lg:text-[4.4rem]"
        >
          Your One-Stop Ticketing Destination
        </h1>
        <p data-reveal className="mt-3 text-lg text-gold-bright sm:text-xl">
          Explore. Book. Experience.
        </p>
        <div data-reveal className="mt-6 sm:mt-8">
          <SearchBar />
        </div>
        <div data-reveal className="mt-4 sm:mt-5">
          <CategoryNav />
        </div>
        {has3D && (
          <div data-reveal className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button
              type="button"
              onClick={enterWalk}
              className="rounded-full bg-gold px-5 py-2.5 font-semibold text-umber shadow-[0_8px_30px_-8px_rgba(231,180,90,0.7)] transition hover:bg-gold-bright"
            >
              Walk the bazaar
            </button>
            <span className="text-[15px] text-ivory/70">or drag the view to look around</span>
          </div>
        )}
      </div>

      <div
        data-reveal
        className="pointer-events-auto mt-5 md:landscape:absolute md:landscape:bottom-8 md:landscape:left-12 md:landscape:mt-0 lg:landscape:left-16"
      >
        <FeatureIndicators />
      </div>
    </div>
  )
}
