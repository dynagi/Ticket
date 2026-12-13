import { useEffect, useRef, useState } from 'react'
import { SkipForward, Volume2, VolumeX } from 'lucide-react'
import AuraMark from '../components/AuraMark'
import { getCategory } from '../data/categories'
import { auraStore, finishIntro, useAura } from '../store/useAuraStore'
import { CUTS, FILM_LENGTH, FINALE, INTRO_VIDEO, shotAt, TITLE } from './film'
import IntroVideoPlayer from './IntroVideoPlayer'
import { cine } from './live'
import { IntroSound } from './sound'

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const ease = (t: number) => t * t * (3 - 2 * t)
/** Seconds either side of a cut that the coloured band takes to cross. */
const SWEEP = 0.42

/** Logo, name and tagline; also the last thing the loading screen shows, so one becomes the other. */
export function Lockup() {
  return (
    <div className="flex flex-col items-center text-center">
      <AuraMark className="h-20 w-20 text-[#ffb547] sm:h-24 sm:w-24" />
      <p className="mt-4 font-display text-6xl font-extrabold tracking-[0.16em] text-white sm:text-8xl [text-indent:0.16em]">AURA</p>
      <p className="mt-4 text-lg font-medium text-white/85 sm:text-2xl">One City. Endless Experiences.</p>
    </div>
  )
}

/** Words, cuts and controls over the welcome film. */
export default function IntroOverlay({ reducedMotion }: { reducedMotion: boolean }) {
  const playing = useAura((s) => s.phase === 'opening')
  const audioOn = useAura((s) => s.audioOn)
  const [shot, setShot] = useState(0)
  const [finale, setFinale] = useState(false)
  const title = useRef<HTMLDivElement>(null)
  const dark = useRef<HTMLDivElement>(null)
  const band = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const enter = useRef<HTMLButtonElement>(null)
  const sound = useRef<IntroSound | null>(null)
  const still = reducedMotion || Boolean(INTRO_VIDEO)

  useEffect(() => {
    if (!playing) return
    setShot(0)
    setFinale(reducedMotion)
    if (still) {
      if (dark.current) dark.current.style.opacity = '0'
      if (title.current) title.current.style.opacity = '0'
      return
    }
    let raf = 0
    const tick = () => {
      const t = cine.time
      const out = clamp((t - TITLE.until + TITLE.fade) / TITLE.fade)
      if (title.current) {
        title.current.style.opacity = String(ease(clamp(t / 0.6)) * (1 - ease(out)))
        // It comes towards the camera, which flies through it.
        title.current.style.transform = `scale(${(1 + t * 0.014 + ease(out) ** 2 * 1.5).toFixed(4)})`
        title.current.style.filter = out > 0 && out < 1 ? `blur(${(ease(out) * 9).toFixed(1)}px)` : 'none'
      }
      if (dark.current) dark.current.style.opacity = String(1 - ease(clamp((t - 1.8) / 2.4)))
      if (bar.current) bar.current.style.transform = `scaleX(${clamp(t / FILM_LENGTH).toFixed(4)})`
      const cut = CUTS.find((c) => Math.abs(c.at - t) < SWEEP)
      if (band.current) {
        band.current.style.visibility = cut ? 'visible' : 'hidden'
        if (cut) {
          const k = (t - cut.at) / SWEEP
          band.current.style.transform = `translateX(${(k * 150).toFixed(2)}%) skewX(-18deg)`
          band.current.style.setProperty('--band', cut.category ? getCategory(cut.category).glow : '#ffb547')
        }
      }
      setShot(shotAt(t).index)
      setFinale(t > FINALE + 0.9)
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [playing, still, reducedMotion])

  // The way in takes the keyboard's focus once it appears.
  useEffect(() => {
    if (finale && playing) enter.current?.focus({ preventScroll: true })
  }, [finale, playing])

  useEffect(() => {
    if (!playing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finishIntro()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [playing])

  // Sound only when the visitor has asked for it.
  const wantsSound = playing && audioOn && !INTRO_VIDEO
  useEffect(() => {
    if (!wantsSound) return
    const s = new IntroSound()
    sound.current = s
    void s.start().then(() => s.scene(shotAt(cine.time).index, false))
    return () => {
      sound.current = null
      s.dispose()
    }
  }, [wantsSound])
  const now = shotAt(shotStart(shot)).shot
  useEffect(() => {
    sound.current?.scene(shot, finale)
  }, [shot, finale])

  if (!playing) return null

  return (
    <section aria-label="Welcome to AURA" data-intro className="fixed inset-0 z-50 overflow-hidden font-body text-white">
      {INTRO_VIDEO && !finale && <IntroVideoPlayer video={INTRO_VIDEO} muted={!audioOn} onEnd={() => setFinale(true)} />}
      <div ref={dark} aria-hidden="true" className="absolute inset-0 bg-[#03050c]" />
      {/* Soft shade so the words stay readable over any picture */}
      <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(to_top,rgba(3,5,14,0.72)_0%,transparent_42%,transparent_78%,rgba(3,5,14,0.55)_100%)]" />

      <div ref={title} className="absolute inset-0 grid place-items-center px-6 opacity-0">
        <Lockup />
      </div>

      {!still && (
        <>
          {/* Widescreen bars, which open again for the way in */}
          {['top-0 origin-top', 'bottom-0 origin-bottom'].map((edge) => (
            <div key={edge} aria-hidden="true" className={`absolute inset-x-0 h-[8.5%] bg-black transition-transform duration-1000 ease-in-out ${edge} ${finale ? 'scale-y-0' : ''}`} />
          ))}
          <div ref={band} aria-hidden="true" className="invisible absolute inset-y-[-10%] left-[-25%] w-[150%] bg-[linear-gradient(90deg,transparent,var(--band)_22%,#fff_50%,var(--band)_78%,transparent)] will-change-transform" />
          {now.word && !finale && (
            <div className="absolute bottom-[15%] left-6 sm:left-16">
              <p key={now.word} aria-label={now.word} className="-m-10 flex overflow-hidden p-10 pb-12 font-display text-6xl font-extrabold leading-none tracking-tight sm:text-[9.5rem] [text-shadow:0_4px_40px_rgba(3,5,14,0.6)]">
                {[...now.word].map((letter, i) => (
                  <span key={i} aria-hidden="true" className="animate-letter" style={{ animationDelay: `${i * 38}ms` }}>
                    {letter}
                  </span>
                ))}
              </p>
              <p key={now.line} className="mt-3 flex animate-rise items-center gap-3 text-2xl font-semibold sm:mt-5 sm:text-3xl [text-shadow:0_2px_14px_rgba(3,5,14,0.9)]">
                <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full" style={{ background: now.category && getCategory(now.category).glow }} />
                {now.line}
              </p>
            </div>
          )}
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
            <div ref={bar} className="h-full origin-left bg-[#ffb547]" />
          </div>
        </>
      )}

      {finale && (
        <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_at_center,rgba(3,5,14,0.78)_0%,rgba(3,5,14,0.45)_45%,transparent_75%)] px-6">
          <div className="flex animate-rise flex-col items-center text-center">
            <AuraMark className="h-16 w-16 text-[#ffb547] sm:h-20 sm:w-20" />
            <p className="mt-3 font-display text-5xl font-extrabold tracking-[0.16em] [text-indent:0.16em] sm:text-7xl">AURA</p>
            <h2 className="mt-5 max-w-[22ch] text-balance font-display text-2xl font-semibold leading-snug sm:text-4xl">Your World of Experiences Awaits.</h2>
            <button
              ref={enter}
              type="button"
              onClick={finishIntro}
              className="mt-8 min-h-14 rounded-full bg-[#ffb547] px-9 text-lg font-bold text-[#1a1030] shadow-[0_0_60px_rgba(255,181,71,0.45)] transition hover:scale-[1.04] hover:bg-[#ffc978]"
            >
              ENTER AURA CITY
            </button>
          </div>
        </div>
      )}

      <div className="absolute right-4 top-4 flex gap-2 sm:right-8 sm:top-7">
        <button
          type="button"
          aria-pressed={audioOn}
          onClick={() => auraStore.set({ audioOn: !audioOn })}
          className="flex min-h-11 items-center gap-2 rounded-full border border-white/30 bg-[#070d1c]/70 px-4 font-semibold backdrop-blur-md transition hover:border-white"
        >
          {audioOn ? <Volume2 className="h-[18px] w-[18px]" aria-hidden="true" /> : <VolumeX className="h-[18px] w-[18px]" aria-hidden="true" />}
          {audioOn ? 'Sound on' : 'Sound off'}
        </button>
        {!finale && (
          <button
            type="button"
            onClick={finishIntro}
            className="flex min-h-11 items-center gap-2 rounded-full border border-white/30 bg-[#070d1c]/70 px-4 font-semibold backdrop-blur-md transition hover:border-white"
          >
            <SkipForward className="h-[18px] w-[18px]" aria-hidden="true" />
            Skip intro
          </button>
        )}
      </div>
    </section>
  )
}

/** A moment inside shot `i`, to look the shot up again. */
function shotStart(i: number) {
  let t = 0
  while (shotAt(t).index < i && t < FILM_LENGTH) t += 0.1
  return t
}
