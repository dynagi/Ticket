import { useEffect, useState } from 'react'
import { useAura } from '../store/useAuraStore'
import { Lockup } from '../intro/IntroOverlay'

/** Building the city. For first-time visitors the logo stays exactly where it is as the welcome film begins. */
export default function LoadingScreen() {
  const phase = useAura((s) => s.phase)
  const progress = useAura((s) => s.progress)
  const done = phase !== 'loading'
  const [gone, setGone] = useState(false)

  useEffect(() => {
    if (!done) return
    const t = window.setTimeout(() => setGone(true), 900)
    return () => window.clearTimeout(t)
  }, [done])

  if (gone) return null

  return (
    <div
      className={`fixed inset-0 z-[55] grid place-items-center bg-[#03050c] px-6 font-body transition-opacity duration-700 ${done ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
    >
      <Lockup />
      <div className="absolute inset-x-0 bottom-[14%] flex flex-col items-center">
        <div role="progressbar" aria-label="Building your city" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} className="h-1 w-60 overflow-hidden rounded-full bg-white/15">
          <div className="h-full origin-left bg-[#ffb547] transition-transform duration-500" style={{ transform: `scaleX(${Math.max(0.05, progress / 100)})` }} />
        </div>
        <p className="mt-3 text-[15px] text-white/75">{progress >= 100 ? 'Switching on the lights' : 'Building your city'}</p>
      </div>
    </div>
  )
}
