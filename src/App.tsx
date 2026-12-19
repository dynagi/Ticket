
import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { setNavigator } from './app/navigator'
import Curtain from './components/Curtain'
import Navbar from './components/Navbar'
import AccountPanel from './components/AccountPanel'
import CityMap from './components/CityMap'
import IntroOverlay from './intro/IntroOverlay'
import HeroSection from './components/HeroSection'
import CategoryModal from './components/CategoryModal'
import LoadingScreen from './components/LoadingScreen'
import WalkHUD from './components/WalkHUD'
import TimeDebug from './components/TimeDebug'
import { useDeviceTier, useReducedMotion } from './hooks/useDeviceTier'
import { useStage } from './cinema/world/stage'
import { stageOf } from './cinema/world/stageOf'
import type { SceneView } from './scene/MarketplaceScene'
import { readSaved } from './cinema/saved'
import { auraStore, useAura } from './store/useAuraStore'
import { startDayNight, TIME_DEBUG, useDayNight, useTheme, type DayPhase } from './store/useDayNight'
import AuthPage from "./auth/AuthPage";
import AdminDashboard from "./admin/AdminDashboard";

// three.js and the scene load as a separate chunk behind the loading screen.
const MarketplaceScene = lazy(() => import('./scene/MarketplaceScene'))
const CinemaApp = lazy(() => import('./cinema/CinemaApp'))
const FlightsApp = lazy(() => import('./air/FlightsApp'))
const TrainsApp = lazy(() => import('./rail/TrainsApp'))

// Known before the first render, so the simple view never loads the 3D engine.
auraStore.set({ simple: readSaved('simple', false) })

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
  const focused = mode === 'walk' || phase === 'moving' || phase === 'focused' || phase === 'opening'

  return (
    <>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-10 bg-linear-to-t from-umber/95 via-umber/80 via-55% to-transparent to-82% transition-opacity duration-700 md:landscape:bg-linear-to-r md:landscape:from-umber/95 md:landscape:via-umber/75 md:landscape:via-28% md:landscape:to-54% ${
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

/** The homepage: the city and everything laid over it. */
function CityOverlay({ webgl, reducedMotion }: { webgl: boolean; reducedMotion: boolean }) {
  const opening = useAura((s) => s.phase === 'opening')
  const entering = useAura((s) => s.phase === 'moving' && s.command?.cmd.type === 'enterCinema')

  return (
    // No box of its own, so clicks between the panels still reach the 3D city.
    <div className="contents font-body text-ivory">
      {!webgl && (
        <div className="absolute inset-0">
          <StaticBackdrop />
        </div>
      )}

      <Scrims />

      {/* Nothing but the film while it plays, or the doors while they open. */}
      <div
        inert={opening || entering}
        className={`contents ${opening ? '[&>*]:invisible' : entering ? '[&>*]:opacity-0! [&>*]:transition-opacity! [&>*]:duration-500!' : ''}`}
      >
        <Navbar />
        <main>
          <HeroSection reducedMotion={reducedMotion} />
        </main>
        <WalkHUD />
        <CategoryModal />
      </div>

      <CityMap />
      <AccountPanel />

      {TIME_DEBUG && <TimeDebug />}
      {webgl && <IntroOverlay reducedMotion={reducedMotion} />}
      {webgl && <LoadingScreen />}
    </div>
  )
}

export default function App() {
  const tier = useDeviceTier()
  const reducedMotion = useReducedMotion()
  const [webgl] = useState(detectWebGL)
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const inCinema = pathname.startsWith('/cinema')

  // The airport journey: its own worlds in the same canvas, with its own panels over them.
  const inAir = pathname.startsWith('/flights')

  // The station journey, built the same way: its own worlds in the canvas, its own panels over them.
  const inRail = pathname.startsWith('/trains')

  const simple = useAura((s) => s.simple)
  const covered = useStage((s) => s.covered)
  const kind = stageOf(pathname)

  // One canvas draws the city, the lobby and the world behind each booking step.
  // It rests in the simple view, while page content covers it, and on the seat step, where the
  // theatre draws its own hall: only one 3D scene renders at a time.
  const view: SceneView = inAir || inRail
    ? (simple ? 'off' : 'stage')
    : !inCinema
      ? 'city'
      : simple
        ? 'off'
        : pathname.replace(/\/$/, '') === '/cinema'
          ? 'lobby'
          : kind && kind !== 'seats' && !covered
            ? 'stage'
            : 'off'

  // Not created until a 3D screen is opened, then kept so going back is instant.
  const [needs3D, setNeeds3D] = useState(view !== 'off')

  if (view !== 'off' && !needs3D) setNeeds3D(true)

  useEffect(() => {
    if (!webgl) auraStore.set({ has3D: false, phase: 'idle' })
  }, [webgl])

  useEffect(() => setNavigator((to) => void navigate(to)), [navigate])

  // Back in the city, nothing is left to cover.
  useLayoutEffect(() => {
    auraStore.set(inCinema || inAir || inRail ? { inCity: false } : { inCity: true, curtain: false })
  }, [inCinema, inAir, inRail])

  const theme = useTheme()

  // Start the day/night system.
  useEffect(() => startDayNight(), [])

  // Update the page theme and location.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.dataset.place = inCinema ? 'cinema' : inAir ? 'airport' : inRail ? 'station' : 'city'
  }, [theme, inCinema, inAir, inRail])

  // Authentication and admin routes.
  if (pathname === "/login") {
    return <AuthPage mode="login" />
  }

  if (pathname === "/signup") {
    return <AuthPage mode="signup" />
  }

  if (pathname === "/admin") {
    return <AdminDashboard />
  }

  return (
    <>
      {webgl && needs3D && (
        <div className={`fixed inset-0 ${inAir || inRail ? 'bg-[#0d1420]' : !inCinema ? 'bg-umber' : view === 'lobby' ? 'bg-[#0b0520]' : 'bg-lav'} ${view === 'off' ? 'invisible' : ''}`}>
          <Suspense fallback={null}>
            <MarketplaceScene
              tier={tier}
              reducedMotion={reducedMotion}
              view={view}
              stage={inCinema && !simple && kind !== 'seats' ? kind : null}
              air={inAir && !simple}
              rail={inRail && !simple}
              cityId={pathname.split('/')[2] ?? ''}
            />
          </Suspense>
        </div>
      )}

      {inAir ? (
        <Suspense fallback={null}>
          <FlightsApp />
        </Suspense>
      ) : inRail ? (
        <Suspense fallback={null}>
          <TrainsApp />
        </Suspense>
      ) : inCinema ? (
        <Suspense fallback={<div className="min-h-dvh bg-white" />}>
          <CinemaApp />
        </Suspense>
      ) : (
        <CityOverlay webgl={webgl} reducedMotion={reducedMotion} />
      )}

      <Curtain />
    </>
  )
}
