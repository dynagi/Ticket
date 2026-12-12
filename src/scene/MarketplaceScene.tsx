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
import MarketplaceBuilding from './MarketplaceBuilding'
import { MaterialsProvider } from './materials'
import DayNightDriver from './DayNightDriver'
import Palace from './Palace'
import { SHOP_INTERIORS, SHOP_PROPS } from './shops'
import InteriorLight from './InteriorLight'
import Beacon from './world/Beacon'
import CityGates from './world/CityGates'
import Drones from './world/Drones'
import HeritageBlocks from './world/HeritageBlocks'
import Skyline from './world/Skyline'
import SkyRail from './world/SkyRail'
import StreetLamps from './world/StreetLamps'
import Streets from './world/Streets'
import Towers from './world/Towers'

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

/** Real lights that follow the camera from lamp to lamp. */
const LAMP_LIGHTS: Record<DeviceTier, number> = { desktop: 4, tablet: 2, mobile: 0 }
const DRONES: Record<DeviceTier, number> = { desktop: 9, tablet: 6, mobile: 4 }
const CROWD: Record<DeviceTier, number> = { desktop: 130, tablet: 60, mobile: 30 }

export default function MarketplaceScene({ tier, reducedMotion }: { tier: DeviceTier; reducedMotion: boolean }) {
  // Never sharper than the screen itself, and capped so big displays stay smooth.
  const maxDpr = Math.min(window.devicePixelRatio || 1, tier === 'desktop' ? 1.5 : 1.25)
  const [fast, setFast] = useState(true)

  return (
    <>
      <ProgressReporter />
      <Canvas
        shadows={tier === 'desktop' ? 'percentage' : false}
        dpr={fast ? maxDpr : Math.min(maxDpr, 1)}
        gl={{ antialias: tier !== 'desktop', powerPreference: 'high-performance' }}
        camera={{ fov: 50, near: 0.2, far: 1200, position: [110, 140, 260] }}
        onPointerMissed={() => setHovered(null)}
        aria-hidden="true"
      >
        {/* If the device struggles, drops to 1x and lighter edge smoothing; stays there if it can't settle. */}
        <PerformanceMonitor bounds={() => [50, 58]} flipflops={2} onDecline={() => setFast(false)} onIncline={() => setFast(true)} onFallback={() => setFast(false)} />
        {DevStats && (
          <Suspense fallback={null}>
            <DevStats />
          </Suspense>
        )}
        <Environment tier={tier} />
        <Suspense fallback={null}>
          <MaterialsProvider>
            <DayNightDriver />
            <Streets />
            <HeritageBlocks />
            <Towers tier={tier} />
            <CityGates />
            <Palace />
            <Beacon />
            <SkyRail />
            <StreetLamps lights={LAMP_LIGHTS[tier]} />
            <Drones count={DRONES[tier]} />
            <Skyline />
            {CATEGORIES.map((c) => {
              const Props = SHOP_PROPS[c.id]
              return (
                <MarketplaceBuilding key={c.id} category={c} interior={SHOP_INTERIORS[c.id]}>
                  <Props />
                </MarketplaceBuilding>
              )
            })}
            <Decorations />
            {tier !== 'mobile' && <InteriorLight />}
            {CROWD[tier] > 0 && <Crowd count={CROWD[tier]} />}
            <Ready />
          </MaterialsProvider>
        </Suspense>
        <CameraRig reducedMotion={reducedMotion} />
        {tier === 'desktop' && <Effects samples={fast ? 4 : 2} />}
      </Canvas>
    </>
  )
}
