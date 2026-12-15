// Which world is behind the journey at each step: the concourse for every counter, the apron for
// the ride out, and the aircraft once you are on board. Only one of them exists at a time.

import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { air, useAir } from '../store'
import { budgetFor, BudgetProvider } from './budget'
import { Airfield, Airliner, STANDS, STAND_Z } from './airfield'
import { Bus } from './gate'
import { useAirMats } from './mats'
import { B, Ready, Words } from './parts'
import { busAt, rideCamera, RIDE_SECONDS } from './ride'
import { HALL } from './terminal'

const TerminalWorld = lazy(() => import('./TerminalWorld'))
const CabinWorld = lazy(() => import('./CabinWorld'))

/** The ride across the apron: the camera is a passenger, and the bus drives itself. */
function RideWorld({ still, desktop }: { still: boolean; desktop: boolean }) {
  const mats = useAirMats()
  const flight = useAir((s) => s.flight)
  const stand = flight?.stand ?? 1
  const camera = useThree((s) => s.camera)
  const from = useRef<number | null>(null)
  const [t, setT] = useState(0)
  const aim = useRef(new THREE.Vector3())

  useFrame(({ clock }) => {
    if (from.current === null) from.current = clock.elapsedTime
    const k = still ? 1 : Math.min(1, (clock.elapsedTime - from.current) / RIDE_SECONDS)
    setT(k)
    const shot = rideCamera(k, stand)
    camera.position.set(...shot.pos)
    aim.current.set(...shot.look)
    camera.lookAt(aim.current)
    if (camera instanceof THREE.PerspectiveCamera && camera.fov !== 66) {
      camera.fov = 66
      camera.updateProjectionMatrix()
    }
    // At the aircraft's steps, the journey carries on inside.
    if (k >= 1 && air.get().step === 'bus') air.set({ step: 'cabin' })
  })

  const pose = busAt(t, stand)
  return (
    <group>
      <Ready />
      <hemisphereLight args={['#dfeaff', '#6c6a62', 1.1]} />
      <directionalLight position={[60, 90, 40]} intensity={1.5} castShadow={desktop} />
      <Airfield mats={mats} />
      {/* The terminal, from the outside, dropping away behind. */}
      <B p={[0, 7, HALL.back - 1]} s={[HALL.half * 2 + 20, 14, 2]} m={mats.wall} />
      <mesh position={[0, 8, HALL.back - 2.1]} material={mats.glass}><planeGeometry args={[HALL.half * 2, 9]} /></mesh>
      {STANDS.map((x, i) => (
        <Airliner
          key={x}
          p={[x, 0, STAND_Z]}
          paint={i + 1 === stand && flight ? flight.airline.paint : ['#1b6f8c', '#2f3a63', '#c2681f', '#8d2f52', '#1b6f8c', '#2f3a63'][i]}
          trim={i + 1 === stand && flight ? flight.airline.trim : ['#3EE6D2', '#9B7BFF', '#FFB547', '#ff9ec4', '#3EE6D2', '#9B7BFF'][i]}
          mats={mats}
          wide={i + 1 === stand ? flight?.cabin === 'wide' : i % 3 === 0}
          far={i + 1 !== stand}
        />
      ))}
      <Bus pose={pose} open={t >= 1} mats={mats} />
      {/* The steps at the aircraft's door, which the bus pulls up to. */}
      <group position={[STANDS[Math.max(0, Math.min(5, stand - 1))] + 2.4, 0, STAND_Z - 6]}>
        <B p={[0, 1.4, 0]} s={[2.4, 0.2, 5.4]} m={mats.steel} r={0.42} />
        <B p={[0, 2.8, -2.6]} s={[2.6, 0.12, 2]} m={mats.steel} />
      </group>
      {t >= 1 && <Words text="Climb aboard" p={[STANDS[Math.max(0, Math.min(5, stand - 1))] + 3, 4.2, STAND_Z - 8]} height={0.6} color="#3EE6D2" glow={1.4} />}
    </group>
  )
}

export default function AirWorlds({ still, tier, level = 0 }: { still: boolean; tier: 'desktop' | 'tablet' | 'mobile'; level?: number }) {
  const step = useAir((s) => s.step)
  const flight = useAir((s) => s.flight)
  const budget = useMemo(() => budgetFor(tier, level), [tier, level])
  const desktop = tier === 'desktop'
  return (
    <BudgetProvider value={budget}>
      <Suspense fallback={null}>
        {step === 'cabin' ? (
          <CabinWorld flight={flight} still={still} />
        ) : step === 'bus' ? (
          <RideWorld still={still} desktop={desktop} />
        ) : (
          <TerminalWorld still={still} desktop={desktop} />
        )}
      </Suspense>
    </BudgetProvider>
  )
}
