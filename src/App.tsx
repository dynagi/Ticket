import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react'
import Navbar from './components/Navbar'
import HeroSection from './components/HeroSection'
import CategoryModal from './components/CategoryModal'
import LoadingScreen from './components/LoadingScreen'
import WalkHUD from './components/WalkHUD'
import TimeDebug from './components/TimeDebug'
import { useDeviceTier, useReducedMotion } from './hooks/useDeviceTier'
import { auraStore, useAura } from './store/useAuraStore'
import { startDayNight, TIME_DEBUG, useDayNight, useTheme, type DayPhase } from './store/useDayNight'

// three.js and the scene load as a separate chunk behind the loading screen.
const MarketplaceScene = lazy(() => import('./scene/MarketplaceScene'))

function detectWebGL() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

/** Readability gradients behind the hero, plus a darker edge while the camera travels. */
function Scrims() {
  const phase = useAura((s) => s.phase)
  const mode = useAura((s) => s.mode)
  const focused = mode === 'walk' || phase === 'moving' || phase === 'focused'
  return (
    <>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-10 bg-linear-to-t from-umber/95 via-umber/75 via-45% to-transparent to-72% transition-opacity duration-700 md:landscape:bg-linear-to-r md:landscape:from-umber/90 md:landscape:via-umber/65 md:landscape:via-28% md:landscape:to-54% ${
          focused ? 'opacity-0' : 'opacity-100'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-10 transition-opacity duration-700 ${phase === 'moving' && mode === 'overview' ? 'opacity-100' : 'opacity-0'}`}
        style={{ background: 'radial-gradient(ellipse at center, transparent 40%, color-mix(in srgb, var(--color-umber) 60%, transparent) 100%)' }}
      />
    </>
  )
}

/** Stands in for the 3D city where WebGL isn't available; still follows the time of day. */
const BACKDROPS: Record<DayPhase, string> = {
  night: 'linear-gradient(180deg, #05080f 0%, #121b38 60%, #1b2850 100%)',
  dawn: 'linear-gradient(180deg, #3a4f8f 0%, #c98a86 55%, #f0a468 100%)',
  day: 'linear-gradient(180deg, #4d8fdb 0%, #a9cbe8 60%, #dbe8f2 100%)',
  dusk: 'linear-gradient(180deg, #34437f 0%, #a8688a 55%, #f0955a 100%)',
}

function StaticBackdrop() {
  const { phase } = useDayNight()
  return (
    <div
      className="h-full w-full"
      style={{ background: BACKDROPS[phase] }}
    />
  )
}

export default function App() {
  const tier = useDeviceTier()
  const reducedMotion = useReducedMotion()
  const [webgl] = useState(detectWebGL)

  useEffect(() => {
    if (!webgl) auraStore.set({ has3D: false, phase: 'idle' })
  }, [webgl])

  const theme = useTheme()

  useEffect(() => startDayNight(), [])
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-umber font-body text-ivory">
      <div className="absolute inset-0">
        {webgl ? (
          <Suspense fallback={null}>
            <MarketplaceScene tier={tier} reducedMotion={reducedMotion} />
          </Suspense>
        ) : (
          <StaticBackdrop />
        )}
      </div>
      <Scrims />
      <Navbar />
      <main>
        <HeroSection reducedMotion={reducedMotion} />
      </main>
      <WalkHUD />
      <CategoryModal />
      {TIME_DEBUG && <TimeDebug />}
      {webgl && <LoadingScreen />}
    </div>
  )
}
