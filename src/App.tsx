import { lazy, Suspense, useEffect, useState } from 'react'
import Navbar from './components/Navbar'
import HeroSection from './components/HeroSection'
import CategoryModal from './components/CategoryModal'
import LoadingScreen from './components/LoadingScreen'
import WalkHUD from './components/WalkHUD'
import { useDeviceTier, useReducedMotion } from './hooks/useDeviceTier'
import { auraStore, useAura } from './store/useAuraStore'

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
        className={`pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(to_top,rgba(42,22,11,0.94)_0%,rgba(42,22,11,0.6)_40%,transparent_66%)] transition-opacity duration-700 md:landscape:bg-[linear-gradient(to_right,rgba(42,22,11,0.85)_0%,rgba(42,22,11,0.5)_30%,transparent_52%)] ${
          focused ? 'opacity-0' : 'opacity-100'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-10 transition-opacity duration-700 ${phase === 'moving' && mode === 'overview' ? 'opacity-100' : 'opacity-0'}`}
        style={{ background: 'radial-gradient(ellipse at center, transparent 40%, rgba(42,22,11,0.6) 100%)' }}
      />
    </>
  )
}

function StaticBackdrop() {
  return (
    <div
      className="h-full w-full"
      style={{ background: 'linear-gradient(180deg, #f2a65e 0%, #c8693a 38%, #5a2a14 70%, #2a160b 100%)' }}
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
      {webgl && <LoadingScreen />}
    </div>
  )
}
