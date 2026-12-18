// Which world is behind the journey at each step: the concourse for every counter, the apron for
// the ride out, and the aircraft once you are on board. Only one of them exists at a time.

import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { air, useAir } from '../store'
import { budgetFor, BudgetProvider } from './budget'
import { Airfield, Airliner, STANDS, STAND_Z, doorAt, stepsFor } from './airfield'
import { Bus } from './gate'
import { useAirMats } from './mats'
import { B, C, Reveal, Words } from './parts'
import { busAt, filmCamera, HERO_SECONDS, RIDE_SECONDS } from './ride'
import { fitFov } from './lens'
import { HALL } from './terminal'

const TerminalWorld = lazy(() => import('./TerminalWorld'))
const CabinWorld = lazy(() => import('./CabinWorld'))

/** The ride across the apron: the camera is a passenger, and the bus drives itself. */
function RideWorld({ still, desktop }: { still: boolean; desktop: boolean }) {
  const mats = useAirMats()
  const flight = useAir((s) => s.flight)
  const stand = flight?.stand ?? 1
  // A flight of a known single-aisle type keeps its own aircraft; everything else is the jumbo.
  const wide = flight?.cabin !== 'narrow'
  const camera = useThree((s) => s.camera)
  const from = useRef<number | null>(null)
  const [t, setT] = useState(0)
  const aim = useRef(new THREE.Vector3())

  useFrame(({ clock }) => {
    if (from.current === null) from.current = clock.elapsedTime
    const seconds = still ? RIDE_SECONDS + HERO_SECONDS : clock.elapsedTime - from.current
    const k = Math.min(1, seconds / RIDE_SECONDS)
    if (k !== t) setT(k)
    const shot = filmCamera(seconds, stand, wide)
    camera.position.set(...shot.pos)
    aim.current.set(...shot.look)
    camera.lookAt(aim.current)
    if (camera instanceof THREE.PerspectiveCamera) {
      const lens = fitFov(shot.fov, camera.aspect)
      if (Math.abs(camera.fov - lens) > 0.01) {
        camera.fov = lens
        camera.updateProjectionMatrix()
      }
    }
    // Once the closing shot has had its moment, the journey carries on inside.
    if (seconds >= RIDE_SECONDS + HERO_SECONDS && air.get().step === 'bus') air.set({ step: 'cabin' })
  })

  const pose = busAt(t, stand, wide)
  const door = doorAt(stand, wide)
  const run = stepsFor(door.sill)
  return (
    <Reveal>
      {/* Late-afternoon light: a warm sun low over the terminal's shoulder, and a cooler one from
          beyond the aircraft that rims its spine and tail against the sky. A fixed set, so the
          world compiles once with it. */}
      <hemisphereLight args={['#d9e6ff', '#6c6258', 0.95]} />
      <directionalLight position={[70, 55, 60]} color="#ffe2bd" intensity={1.8} castShadow={desktop} />
      <directionalLight position={[-90, 30, -160]} color="#ffc48a" intensity={1.1} />
      <Airfield mats={mats} />
      {/* The terminal, from the outside, dropping away behind. */}
      <B p={[0, 7, HALL.back - 1]} s={[HALL.half * 2 + 20, 14, 2]} m={mats.wall} />
      <mesh position={[0, 8, HALL.back - 2.1]} material={mats.glass}><planeGeometry args={[HALL.half * 2, 9]} /></mesh>
      {STANDS.map((x, i) => (
        <Airliner
          key={x}
          p={[x, 0, STAND_Z]}
          paint={i + 1 === stand && flight ? flight.airline.paint : ['#1b6f8c', '#2f3a63', '#c2681f'][i % 3]}
          trim={i + 1 === stand && flight ? flight.airline.trim : ['#3EE6D2', '#9B7BFF', '#FFB547'][i % 3]}
          mats={mats}
          wide={i + 1 === stand ? wide : i % 2 === 0}
          far={i + 1 !== stand}
          name={i + 1 === stand ? flight?.airline.name : undefined}
          code={i + 1 === stand ? flight?.airline.code : undefined}
        />
      ))}
      <Bus pose={pose} open={t >= 1} mats={mats} />
      {/* The steps up to the aircraft's first door, which the bus pulls up beside. */}
      <group position={[door.x + 1.3, 0, door.z - 0.8 - run / 2]}>
        <group position={[0, door.sill / 2, 0]} rotation-x={-Math.atan2(door.sill, run)}>
          <B p={[0, 0.1, 0]} s={[1.8, 0.2, Math.hypot(door.sill, run)]} m={mats.steel} />
          {[-1, 1].map((sx) => <B key={sx} p={[sx * 0.9, 1, 0]} s={[0.06, 0.06, Math.hypot(door.sill, run)]} m={mats.steel} />)}
        </group>
        <B p={[-0.2, door.sill - 0.1, run / 2 + 0.8]} s={[2.4, 0.2, 1.6]} m={mats.steel} />
        {[-1, 1].map((sx) => <C key={sx} p={[sx * 0.8, door.sill / 2, run / 2 + 0.8]} r={0.1} h={door.sill} m={mats.steel} />)}
      </group>
      {t >= 1 && <Words text="Climb aboard" p={[door.x + 2.5, door.sill + 2, door.z - 1]} height={0.8} color="#3EE6D2" glow={1.4} />}
    </Reveal>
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
