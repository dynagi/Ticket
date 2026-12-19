// The whole station, as one world: the forecourt and façade, the Star Chamber with its windows and
// stall, the concourse and its board, and the platforms with the trains. Built a wave a frame so
// the tab keeps answering while it arrives, and lit for dusk like the airport.

import { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { useBudget } from '../../air/world/budget'
import { useAirMats, type AirMats } from '../../air/world/mats'
import { Words } from '../../air/world/parts'
import { Skyline, SkyLight } from '../../air/world/sky'
import { useWaves } from '../../air/world/staged'
import { rail, useRail } from '../store'
import Chamber from './Chamber'
import Concourse from './Concourse'
import { BookingWindows, ChaiStall, PaymentWindows } from './Counters'
import Facade from './Facade'
import { EveningSky, Reveal } from './kit'
import { useRailMats } from './mats'
import Platforms from './Platforms'
import { CHAMBER, coachFor, doorOf, laneOf, obstacles, PLATFORM, standable } from './station'
import Walker from './Walker'

/** Travellers: some waiting by the trains, some walking the islands and the concourse. */
function Crowd({ mats, still }: { mats: AirMats; still: boolean }) {
  const { crowd } = useBudget()
  const group = useRef<THREE.Group>(null)
  const folk = useMemo(() => {
    const boxes = obstacles()
    const out: { x: number; z: number; walk: number; from: number; tint: string; sari: boolean }[] = []
    const tints = ['#c2410c', '#1d4ed8', '#be185d', '#15803d', '#6b21a8', '#b45309', '#334155', '#f59e0b']
    for (let i = 0; out.length < crowd * 2 && i < 400; i++) {
      const walking = i % 3 === 0
      const island = PLATFORM.centres[i % 2]
      const x = walking ? laneOf(island + (i % 4 < 2 ? 1 : -1)) : island + (((i * 37) % 60) / 10 - 3)
      const z = walking ? PLATFORM.from - 10 - ((i * 53) % 160) : PLATFORM.from - 6 - ((i * 71) % 200)
      const inHall = i % 5 === 4
      const px = inHall ? ((i * 29) % 44) - 22 : x
      const pz = inHall ? -8 - ((i * 13) % 14) : z
      if (!standable(px, pz, boxes)) continue
      out.push({ x: px, z: pz, walk: walking && !inHall ? 1.1 + (i % 5) * 0.15 : 0, from: pz, tint: tints[i % tints.length], sari: i % 4 === 1 })
    }
    return out
  }, [crowd])
  useFrame(({ clock }) => {
    if (!group.current || still) return
    group.current.children.forEach((person, i) => {
      const f = folk[i]
      if (!f?.walk) return
      // Up and down the island, turning at each end.
      const run = 120
      const t = (clock.elapsedTime * f.walk + i * 17) % (run * 2)
      const d = t < run ? t : run * 2 - t
      person.position.z = f.from - d
      person.rotation.y = t < run ? Math.PI : 0
      person.position.y = Math.abs(Math.sin(clock.elapsedTime * f.walk * 3.4 + i)) * 0.03
    })
  })
  return (
    <group ref={group}>
      {folk.map((f, i) => (
        <group key={i} position={[f.x, 0, f.z]} rotation-y={(i * 1.7) % (Math.PI * 2)}>
          <mesh position={[0, f.sari ? 0.7 : 0.62, 0]} castShadow>
            {f.sari ? <coneGeometry args={[0.3, 1.4, 10]} /> : <capsuleGeometry args={[0.2, 0.7, 4, 10]} />}
            <meshStandardMaterial color={f.tint} roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.45, 0]} material={mats.skin}><sphereGeometry args={[0.14, 10, 8]} /></mesh>
          {i % 3 === 1 && <mesh position={[0.28, 0.3, 0]} material={mats.bag}><boxGeometry args={[0.28, 0.5, 0.2]} /></mesh>}
        </group>
      ))}
    </group>
  )
}

/** At the platform: a light over your coach's door, and the way in. */
function Door() {
  const train = useRail((s) => s.train)
  const klass = useRail((s) => s.klass)
  const coach = useRail((s) => s.coach)
  const step = useRail((s) => s.step)
  const id = train ? coachFor({ train, klass, coach }) : null
  if (!train || !id) return null
  const door = doorOf(train, id)
  const board = () => {
    if (rail.get().step === 'platform') rail.set({ coach: id, step: 'coach' })
  }
  return (
    <group position={[door.x + door.side * 0.9, 0, door.z + 0.6]}>
      {step === 'platform' && <Words text={`Board ${id}`} p={[0, 3.6, 0]} r={door.side > 0 ? -Math.PI / 2 : Math.PI / 2} height={0.5} color="#3EE6D2" glow={2} />}
      <mesh
        position={[0, 1.2, 0]}
        visible={false}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); if (rail.get().step === 'platform') document.body.style.cursor = 'pointer' }}
        onPointerOut={() => { document.body.style.cursor = '' }}
        onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); board() }}
      >
        <boxGeometry args={[1.4, 2.6, 1.6]} />
      </mesh>
    </group>
  )
}

/** The hall's few real lights. Like the airport, a fixed set, so no shader is compiled twice. */
function Lights({ desktop }: { desktop: boolean }) {
  const { shadow } = useBudget()
  return (
    <>
      <hemisphereLight args={['#c9d6f0', '#5a4a3a', 0.9]} />
      {/* The evening sun, low in the west, across the front of the building. */}
      <directionalLight
        position={[-140, 60, 160]}
        intensity={2.3}
        color="#ffc98a"
        castShadow={desktop && shadow > 0}
        shadow-mapSize={[shadow || 512, shadow || 512]}
        shadow-bias={-0.0006}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-far={500}
      />
      <directionalLight position={[60, 40, -120]} intensity={0.5} color="#bcd0ff" />
      {/* The Star Chamber's lanterns, and the concourse. */}
      <pointLight position={[0, 9, (CHAMBER.front + CHAMBER.back) / 2 + 4]} color="#ffd9a6" intensity={90} distance={26} decay={1.5} />
      <pointLight position={[0, 9, CHAMBER.back + 4]} color="#ffd9a6" intensity={60} distance={20} decay={1.5} />
      <pointLight position={[0, 10, -15]} color="#fff1dc" intensity={80} distance={40} decay={1.4} />
    </>
  )
}

export default function StationWorld({ still, desktop }: { still: boolean; desktop: boolean }) {
  const mats = useAirMats()
  const rm = useRailMats()
  const { env, lite } = useBudget()
  const built = useWaves(4, still)
  return (
    <Reveal built={built > 3}>
      {env && <SkyLight />}
      <EveningSky />
      <Lights desktop={desktop} />
      {/* Wave 1: the front of the station and the visitor in front of it. */}
      <Facade rm={rm} mats={mats} />
      <Walker still={still} mats={mats} />
      {/* Wave 2: the booking hall and everything in it. */}
      {built > 1 && (
        <>
          <Chamber rm={rm} mats={mats} />
          <BookingWindows rm={rm} mats={mats} />
          <ChaiStall rm={rm} mats={mats} />
          <PaymentWindows rm={rm} mats={mats} />
        </>
      )}
      {/* Wave 3: the concourse, the platforms and the trains. */}
      {built > 2 && (
        <>
          <Concourse rm={rm} mats={mats} />
          <Platforms rm={rm} mats={mats} lite={lite} />
          <Door />
        </>
      )}
      {/* Wave 4: the people, and the city round about. */}
      {built > 3 && (
        <>
          <Crowd mats={mats} still={still} />
          <Skyline z={-760} mats={mats} />
        </>
      )}
    </Reveal>
  )
}
