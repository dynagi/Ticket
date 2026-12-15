// What there is to see out of the terminal's windows: apron, stands, the runway beyond, and an
// aircraft at each stand. Seen through glass, so it is built for the look of it, not for detail.

import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { AirMats } from './mats'
import { B, C, span, type Vec3 } from './parts'
import { HALL } from './terminal'

/** Where the apron begins, in front of the terminal's glass wall. */
export const APRON_FROM = HALL.back - 4
export const APRON_TO = APRON_FROM - 150
/** The six stands, across the apron. */
export const STANDS = span(6, -46, 46)
export const STAND_Z = APRON_FROM - 26

export const standAt = (n: number): Vec3 => [STANDS[Math.max(0, Math.min(5, n - 1))], 0, STAND_Z]

/** An airliner, nose pointing at the terminal, in an airline's colours. */
export function Airliner({ p, paint, trim, mats, r = 0, wide = false }: { p: Vec3; paint: string; trim: string; mats: AirMats; r?: number; wide?: boolean }) {
  const body = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f0f2f5', roughness: 0.3, metalness: 0.3 }), [])
  const tail = useMemo(() => new THREE.MeshStandardMaterial({ color: paint, roughness: 0.4, metalness: 0.2 }), [paint])
  const stripe = useMemo(() => new THREE.MeshStandardMaterial({ color: trim, roughness: 0.4, emissive: trim, emissiveIntensity: 0.25 }), [trim])
  const L = wide ? 32 : 22
  const R = wide ? 1.9 : 1.5
  const span2 = wide ? 30 : 22
  const beacon = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    if (beacon.current) beacon.current.intensity = Math.sin(clock.elapsedTime * 3) > 0.8 ? 6 : 0
  })
  return (
    <group position={p} rotation-y={r}>
      {/* Fuselage, lying along z with the nose at +z. */}
      <mesh position={[0, R + 1.9, 0]} rotation-x={Math.PI / 2} material={body} castShadow>
        <capsuleGeometry args={[R, L - R * 2, 6, 18]} />
      </mesh>
      <mesh position={[0, R + 1.9, 0]} rotation-x={Math.PI / 2} material={stripe}>
        <cylinderGeometry args={[R + 0.012, R + 0.012, L * 0.62, 20, 1, true]} />
      </mesh>
      {/* Wings and tailplane. */}
      <mesh position={[0, R + 1.5, -L * 0.04]} material={body} castShadow>
        <boxGeometry args={[span2, 0.3, 4.4]} />
      </mesh>
      <mesh position={[0, R + 2.6, -L * 0.42]} material={body}>
        <boxGeometry args={[span2 * 0.38, 0.22, 2]} />
      </mesh>
      {/* Fin. */}
      <mesh position={[0, R + 4.6, -L * 0.45]} material={tail} castShadow>
        <boxGeometry args={[0.26, 5.2, 3.4]} />
      </mesh>
      {/* Engines. */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * span2 * 0.27, R + 0.5, 0.6]}>
          <mesh rotation-x={Math.PI / 2} material={tail}>
            <cylinderGeometry args={[1.05, 0.95, 3.6, 18, 1, true]} />
          </mesh>
          <mesh position={[0, 0, 1.7]} rotation-x={Math.PI / 2} material={mats.dark}>
            <cylinderGeometry args={[0.95, 0.95, 0.2, 18]} />
          </mesh>
        </group>
      ))}
      {/* Gear. */}
      <C p={[0, 0.95, L * 0.34]} r={0.14} h={1.9} m={mats.steel} />
      {[-1, 1].map((s) => (
        <C key={s} p={[s * 2.6, 0.95, -L * 0.04]} r={0.18} h={1.9} m={mats.steel} />
      ))}
      <pointLight ref={beacon} position={[0, R + 3.4, 0]} color="#ff4a3d" distance={22} decay={2} />
      {/* Cabin windows, as one lit stripe rather than many holes. */}
      <mesh position={[0, R + 2.5, 0]} rotation-x={Math.PI / 2} material={stripe}>
        <cylinderGeometry args={[R + 0.014, R + 0.014, L * 0.7, 20, 1, true, 0, 0.5]} />
      </mesh>
    </group>
  )
}

/** The air bridge reaching from the terminal to a parked aircraft. */
export function AirBridge({ p, mats, reach = 14 }: { p: Vec3; mats: AirMats; reach?: number }) {
  return (
    <group position={p}>
      <C p={[0, 2.2, 0]} r={2.1} h={4.4} m={mats.wall} sides={20} />
      <group position={[0, 3.4, -reach / 2]}>
        <B p={[0, 0, 0]} s={[2.6, 2.4, reach]} m={mats.wall} />
        <mesh position={[1.32, 0.3, 0]} rotation-y={Math.PI / 2} material={mats.glass}>
          <planeGeometry args={[reach * 0.9, 1.1]} />
        </mesh>
        <mesh position={[-1.32, 0.3, 0]} rotation-y={Math.PI / 2} material={mats.glass}>
          <planeGeometry args={[reach * 0.9, 1.1]} />
        </mesh>
      </group>
      <B p={[0, 3.4, -reach - 0.8]} s={[3, 2.8, 1.6]} m={mats.steel} />
      {[-1, 1].map((s) => <C key={s} p={[s * 0.9, 1.7, -reach - 0.4]} r={0.12} h={3.4} m={mats.steel} />)}
    </group>
  )
}

/** The apron, its markings, the grass beyond and the runway on the horizon. */
export function Airfield({ mats }: { mats: AirMats }) {
  const paint = useMemo(() => new THREE.MeshStandardMaterial({ color: '#efe08a', roughness: 0.9 }), [])
  const white = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e6e8ec', roughness: 0.9 }), [])
  const mid = (APRON_FROM + APRON_TO) / 2
  return (
    <group>
      <mesh position={[0, -0.02, mid]} rotation-x={-Math.PI / 2} material={mats.apron} receiveShadow>
        <planeGeometry args={[260, APRON_FROM - APRON_TO]} />
      </mesh>
      <mesh position={[0, -0.04, APRON_TO - 160]} rotation-x={-Math.PI / 2} material={mats.grass}>
        <planeGeometry args={[700, 360]} />
      </mesh>
      {/* Lead-in lines to each stand, and the stop bar at the end of them. */}
      {STANDS.map((x) => (
        <group key={x}>
          <mesh position={[x, 0.01, STAND_Z - 22]} rotation-x={-Math.PI / 2} material={paint}>
            <planeGeometry args={[0.35, 44]} />
          </mesh>
          <mesh position={[x, 0.01, STAND_Z + 4]} rotation-x={-Math.PI / 2} material={paint}>
            <planeGeometry args={[7, 0.4]} />
          </mesh>
        </group>
      ))}
      {/* The taxiway across the apron, and the runway beyond it. */}
      <mesh position={[0, 0, APRON_TO + 18]} rotation-x={-Math.PI / 2} material={mats.apron}>
        <planeGeometry args={[320, 24]} />
      </mesh>
      {span(26, -150, 150).map((x) => (
        <mesh key={x} position={[x, 0.012, APRON_TO + 18]} rotation-x={-Math.PI / 2} material={paint}>
          <planeGeometry args={[6, 0.3]} />
        </mesh>
      ))}
      <mesh position={[0, -0.01, APRON_TO - 58]} rotation-x={-Math.PI / 2} material={mats.apron}>
        <planeGeometry args={[560, 44]} />
      </mesh>
      {span(30, -250, 250).map((x) => (
        <mesh key={x} position={[x, 0.012, APRON_TO - 58]} rotation-x={-Math.PI / 2} material={white}>
          <planeGeometry args={[11, 0.7]} />
        </mesh>
      ))}
      {/* The control tower, away to one side. */}
      <group position={[108, 0, APRON_TO + 40]}>
        <C p={[0, 15, 0]} r={3.2} h={30} m={mats.wall} sides={18} />
        <C p={[0, 31, 0]} r={6} h={4} r2={5} m={mats.glass} sides={18} />
        <C p={[0, 33.4, 0]} r={6.4} h={0.5} m={mats.steel} sides={18} />
      </group>
      {/* Apron floodlights. */}
      {span(4, -70, 70).map((x) => (
        <group key={x} position={[x, 0, APRON_FROM - 54]}>
          <C p={[0, 11, 0]} r={0.3} h={22} m={mats.steel} />
          <B p={[0, 22.4, 0]} s={[4, 0.5, 1]} m={mats.dark} />
          <pointLight position={[0, 21.6, 0]} color="#ffeccd" intensity={60} distance={70} decay={2} />
        </group>
      ))}
    </group>
  )
}
