// The person you follow, in the terminal and aboard the aircraft alike: a coat, a head, legs that
// swing with the pace and a case wheeled along behind. The walkers hold the refs and do the moving;
// this only draws.

import { forwardRef, useImperativeHandle, useRef } from 'react'
import * as THREE from 'three'
import type { AirMats } from './mats'
import { B, C } from './parts'

export interface TravellerHandle {
  /** The whole figure, to be placed and turned by whoever is walking it. */
  group: THREE.Group | null
  /** Swings the legs and arms for a pace, and rocks the body a little. */
  stride: (phase: number, effort: number) => void
}

export const Traveller = forwardRef<TravellerHandle, { mats: AirMats; bag?: boolean }>(function Traveller(
  { mats, bag = true },
  handle,
) {
  const group = useRef<THREE.Group>(null)
  const legs = useRef<THREE.Group[]>([])
  const arms = useRef<THREE.Group[]>([])

  useImperativeHandle(handle, () => ({
    get group() {
      return group.current
    },
    stride(phase: number, effort: number) {
      const swing = Math.sin(phase) * 0.5 * Math.min(1, effort)
      legs.current.forEach((leg, i) => leg && (leg.rotation.x = i ? -swing : swing))
      arms.current.forEach((arm, i) => arm && (arm.rotation.x = i ? swing * 0.7 : -swing * 0.7))
      if (group.current) group.current.rotation.z = Math.sin(phase) * 0.03 * Math.min(1, effort)
    },
  }))

  return (
    <group ref={group}>
      <mesh position={[0, 1.0, 0]} castShadow>
        <capsuleGeometry args={[0.22, 0.56, 4, 12]} />
        <meshStandardMaterial color="#2f4f72" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.55, 0]} material={mats.skin} castShadow>
        <sphereGeometry args={[0.15, 16, 12]} />
      </mesh>
      {/* Hair, so the back of the head is not a bare ball. */}
      <mesh position={[0, 1.6, -0.02]}>
        <sphereGeometry args={[0.155, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
        <meshStandardMaterial color="#1b1512" roughness={1} />
      </mesh>
      {[-1, 1].map((s, i) => (
        <group key={`leg${i}`} ref={(g) => void (legs.current[i] = g!)} position={[s * 0.1, 0.72, 0]}>
          <mesh position={[0, -0.36, 0]} castShadow>
            <capsuleGeometry args={[0.085, 0.5, 4, 8]} />
            <meshStandardMaterial color="#20262f" roughness={0.95} />
          </mesh>
        </group>
      ))}
      {[-1, 1].map((s, i) => (
        <group key={`arm${i}`} ref={(g) => void (arms.current[i] = g!)} position={[s * 0.27, 1.26, 0]}>
          <mesh position={[0, -0.26, 0]}>
            <capsuleGeometry args={[0.062, 0.4, 4, 8]} />
            <meshStandardMaterial color="#2f4f72" roughness={0.9} />
          </mesh>
        </group>
      ))}
      {bag && (
        <>
          <B p={[0.42, 0.34, -0.12]} s={[0.3, 0.52, 0.2]} m={mats.bag} />
          <C p={[0.42, 0.68, -0.12]} r={0.02} h={0.3} m={mats.dark} />
        </>
      )}
    </group>
  )
})
