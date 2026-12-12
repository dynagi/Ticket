import type { Vec3 } from '../data/categories'
import { useMats } from './materials'
import { onionGeo } from './utils'

/** Small domed pavilion on four pillars, the signature rooftop element of Rajput palaces. */
export function Chhatri({ position, scale = 1 }: { position: Vec3; scale?: number }) {
  const m = useMats()
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.05, 0]} material={m.carved}>
        <boxGeometry args={[1, 0.1, 1]} />
      </mesh>
      {[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x * 0.38, 0.5, z * 0.38]} material={m.carved}>
          <cylinderGeometry args={[0.05, 0.065, 0.8, 6]} />
        </mesh>
      ))}
      <mesh position={[0, 0.95, 0]} material={m.carved}>
        <boxGeometry args={[1.08, 0.1, 1.08]} />
      </mesh>
      <mesh position={[0, 1, 0]} geometry={onionGeo(0.45, 0.75)} material={m.marble} />
      <Finial position={[0, 1.72, 0]} scale={0.6} />
    </group>
  )
}

/** Gold kalash finial that tops domes. */
export function Finial({ position, scale = 1 }: { position: Vec3; scale?: number }) {
  const m = useMats()
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.1, 0]} material={m.gold}>
        <sphereGeometry args={[0.13, 10, 8]} />
      </mesh>
      <mesh position={[0, 0.3, 0]} material={m.gold}>
        <sphereGeometry args={[0.09, 10, 8]} />
      </mesh>
      <mesh position={[0, 0.55, 0]} material={m.gold}>
        <coneGeometry args={[0.05, 0.35, 8]} />
      </mesh>
    </group>
  )
}
