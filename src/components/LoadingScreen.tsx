import { useEffect, useState } from 'react'
import { useAura } from '../store/useAuraStore'
import AuraMark from './AuraMark'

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
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-50 grid place-items-center bg-umber transition-opacity duration-700 ${
        done ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      style={{ backgroundImage: 'radial-gradient(ellipse at 50% 120%, rgba(231,180,90,0.22), transparent 60%)' }}
    >
      <div className="flex flex-col items-center text-center">
        <AuraMark className="h-14 w-14 animate-pulse text-gold" />
        <p className="mt-4 font-display text-4xl tracking-[0.2em] text-ivory">AURA</p>
        <div className="mt-6 h-[3px] w-56 overflow-hidden rounded-full bg-ivory/10">
          <div className="h-full bg-gold transition-[width] duration-300" style={{ width: `${Math.max(6, progress)}%` }} />
        </div>
        <p className="mt-3 text-sm text-ivory/60">Opening the marketplace gates… {Math.round(progress)}%</p>
      </div>
    </div>
  )
}
