import { lazy, Suspense, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { PerformanceMonitor, useProgress } from '@react-three/drei'
import { CATEGORIES } from '../data/categories'
import type { DeviceTier } from '../hooks/useDeviceTier'
import { auraStore, setHovered } from '../store/useAuraStore'
import CameraRig from '../navigation/CameraRig'
import Crowd from './Crowd'
import Decorations from './Decorations'
import Effects from './Effects'
import Environment from './Environment'
import Fountain from './Fountain'
import MarketplaceBuilding from './MarketplaceBuilding'
import { MaterialsProvider } from './materials'
import Palace, { CityBackdrop } from './Palace'
import { SHOP_INTERIORS, SHOP_PROPS } from './shops'
import InteriorLight from './InteriorLight'
import CityWall from './world/CityWall'
import FillerShops from './world/FillerShops'
import Havelis from './world/Havelis'
import Streets from './world/Streets'

// Frame-rate panel: development builds only, with ?stats in the URL.
const DevStats =
  import.meta.env.DEV && new URLSearchParams(window.location.search).has('stats') ? lazy(() => import('./DevStats')) : null

/** Reports texture loading progress to the loading screen. */
function ProgressReporter() {
  const { progress } = useProgress()
  useEffect(() => {
    if (auraStore.get().phase === 'loading') auraStore.set({ progress })
  }, [progress])
  return null
}

/** Mounted after everything inside Suspense has loaded: wait two frames for shaders, then start the intro. */
function Ready() {
  useEffect(() => {
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        if (auraStore.get().phase === 'loading') auraStore.set({ phase: 'intro', progress: 100 })
      })
    })
    return () => cancelAnimationFrame(raf)
  }, [])
  return null
}

const CROWD: Record<DeviceTier, number> = { desktop: 130, tablet: 60, mobile: 30 }

export default function MarketplaceScene({ tier, reducedMotion }: { tier: DeviceTier; reducedMotion: boolean }) {
  const maxDpr = tier === 'desktop' ? 1.5 : 1.25
  const [dpr, setDpr] = useState(maxDpr)

  useEffect(() => setDpr(maxDpr), [maxDpr])

  return (
    <>
      <ProgressReporter />
      <Canvas
        shadows={tier !== 'mobile' ? 'percentage' : false}
        dpr={dpr}
        gl={{ antialias: tier !== 'desktop', powerPreference: 'high-performance' }}
        camera={{ fov: 50, near: 0.2, far: 1200, position: [110, 140, 260] }}
        onPointerMissed={() => setHovered(null)}
        aria-hidden="true"
      >
        <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(maxDpr)} />
        {DevStats && (
          <Suspense fallback={null}>
            <DevStats />
          </Suspense>
        )}
        <Environment tier={tier} />
        <Suspense fallback={null}>
          <MaterialsProvider>
            <Streets />
            <FillerShops />
            <Havelis />
            <CityWall />
            <Palace />
            <CityBackdrop />
            <Fountain />
            {CATEGORIES.map((c) => {
              const Props = SHOP_PROPS[c.id]
              return (
                <MarketplaceBuilding key={c.id} category={c} interior={SHOP_INTERIORS[c.id]}>
                  <Props />
                </MarketplaceBuilding>
              )
            })}
            <Decorations tier={tier} />
            {tier !== 'mobile' && <InteriorLight />}
            {CROWD[tier] > 0 && <Crowd count={CROWD[tier]} />}
            <Ready />
          </MaterialsProvider>
        </Suspense>
        <CameraRig reducedMotion={reducedMotion} />
        {tier === 'desktop' && <Effects />}
      </Canvas>
    </>
  )
}
