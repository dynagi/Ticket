import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { useMats } from '../materials'
import { Front, Roof, useShop } from '../MarketplaceBuilding'
import { useDisposeOnUnmount } from '../utils'

/** Transport house: a painted touring bus with a loaded roof rack, and a great carriage wheel on the roof. */
export default function BusesShop() {
  const m = useMats()
  const { mats } = useShop()
  const wheel = useRef<THREE.Group>(null)

  const own = useMemo(
    () => ({
      glass: new THREE.MeshStandardMaterial({ color: '#1d2630', emissive: '#ffcf90', emissiveIntensity: 0.4, roughness: 0.2 }),
      tyre: new THREE.MeshStandardMaterial({ color: '#1b1714', roughness: 0.9 }),
      lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, 1.6), toneMapped: false }),
      luggage: new THREE.MeshStandardMaterial({ color: '#7a4b2a', roughness: 0.9 }),
      bundle: new THREE.MeshStandardMaterial({ color: '#2e6f8e', roughness: 0.9 }),
    }),
    [],
  )
  useDisposeOnUnmount(own)

  useFrame((_, dt) => {
    if (wheel.current) wheel.current.rotation.z -= dt * 0.35
  })

  return (
    <group>
      {/* Bus parked in front of the shop */}
      <Front>
      <group position={[3.4, 0, 4.85]}>
        <RoundedBox args={[4.6, 1.55, 1.7]} radius={0.18} smoothness={3} position={[0, 1.3, 0]} material={mats.cloth} />
        <mesh position={[0, 1.6, 0]} material={own.glass}>
          <boxGeometry args={[3.9, 0.55, 1.72]} />
        </mesh>
        <mesh position={[2.31, 1.45, 0]} material={own.glass}>
          <boxGeometry args={[0.04, 0.8, 1.4]} />
        </mesh>
        <mesh position={[0, 0.72, 0]} material={m.gold}>
          <boxGeometry args={[4.62, 0.08, 1.72]} />
        </mesh>
        {[-1.5, 1.5].flatMap((x) =>
          [-0.8, 0.8].map((z) => (
            <mesh key={`${x}${z}`} position={[x, 0.4, z]} rotation-x={Math.PI / 2} material={own.tyre}>
              <cylinderGeometry args={[0.38, 0.38, 0.28, 16]} />
            </mesh>
          )),
        )}
        {[-0.55, 0.55].map((z) => (
          <mesh key={z} position={[2.32, 0.85, z]} material={own.lamp}>
            <sphereGeometry args={[0.09, 10, 8]} />
          </mesh>
        ))}
        {/* Roof rack and luggage */}
        <mesh position={[0, 2.13, 0]} material={m.iron}>
          <boxGeometry args={[3.2, 0.06, 1.4]} />
        </mesh>
        <mesh position={[-0.8, 2.36, 0.2]} material={own.luggage}>
          <boxGeometry args={[0.8, 0.4, 0.6]} />
        </mesh>
        <mesh position={[0.3, 2.32, -0.25]} material={own.bundle}>
          <boxGeometry args={[0.9, 0.32, 0.6]} />
        </mesh>
        <mesh position={[1.1, 2.38, 0.2]} rotation-x={Math.PI / 2} material={own.luggage}>
          <cylinderGeometry args={[0.24, 0.24, 0.7, 12]} />
        </mesh>
      </group>

      </Front>

      {/* Spoked wheel emblem */}
      <Roof>
      <group position={[0, 7.2, -0.8]}>
        <group ref={wheel}>
          <mesh material={m.gold}>
            <torusGeometry args={[1.25, 0.1, 8, 40]} />
          </mesh>
          {Array.from({ length: 8 }, (_, i) => (
            <mesh key={i} rotation-z={(i / 8) * Math.PI} material={m.gold}>
              <boxGeometry args={[0.07, 2.5, 0.07]} />
            </mesh>
          ))}
          <mesh rotation-x={Math.PI / 2} material={m.gold}>
            <cylinderGeometry args={[0.2, 0.2, 0.18, 14]} />
          </mesh>
        </group>
        <mesh position={[0, -1.6, 0]} material={m.carved}>
          <boxGeometry args={[0.35, 1.2, 0.35]} />
        </mesh>
      </group>
      </Roof>
    </group>
  )
}
