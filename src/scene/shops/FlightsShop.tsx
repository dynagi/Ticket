import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useMats } from '../materials'
import { Roof, useShop } from '../MarketplaceBuilding'
import { Finial } from '../parts'
import { onionGeo, useDisposeOnUnmount } from '../utils'

/** Royal aviation house: an airliner on a pylon above the roof and a domed control tower. */
export default function FlightsShop() {
  const m = useMats()
  const { mats } = useShop()
  const plane = useRef<THREE.Group>(null)

  const own = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({ color: '#f5efe6', roughness: 0.35, metalness: 0.2 }),
      glass: new THREE.MeshStandardMaterial({ color: '#1b2a3a', emissive: '#ffd9a0', emissiveIntensity: 0.7 }),
    }),
    [],
  )
  useDisposeOnUnmount(own)

  useFrame(({ clock }) => {
    const p = plane.current
    if (!p) return
    const t = clock.elapsedTime
    p.position.y = 8 + Math.sin(t * 0.8) * 0.15
    p.rotation.z = 0.14 + Math.sin(t * 0.6) * 0.03
    p.rotation.x = Math.sin(t * 0.5) * 0.07
  })

  return (
    <Roof>
      <mesh position={[0, 6.5, -0.6]} material={m.gold}>
        <cylinderGeometry args={[0.07, 0.12, 2.5, 8]} />
      </mesh>
      <group ref={plane} position={[0, 8, -0.6]} scale={1.25}>
        <mesh rotation-z={Math.PI / 2} material={own.body}>
          <cylinderGeometry args={[0.3, 0.3, 3.2, 16]} />
        </mesh>
        <mesh position={[1.6, 0, 0]} scale={[1.5, 1, 1]} material={own.body}>
          <sphereGeometry args={[0.3, 16, 12]} />
        </mesh>
        <mesh position={[-2, 0.05, 0]} rotation-z={Math.PI / 2} material={own.body}>
          <coneGeometry args={[0.3, 0.8, 16]} />
        </mesh>
        {[0.29, -0.29].map((z) => (
          <mesh key={z} position={[0.25, 0.08, z]} material={own.glass}>
            <boxGeometry args={[2.3, 0.08, 0.04]} />
          </mesh>
        ))}
        <mesh position={[1.75, 0.12, 0]} material={own.glass}>
          <boxGeometry args={[0.3, 0.12, 0.42]} />
        </mesh>
        {[1, -1].map((s) => (
          <group key={s}>
            <mesh position={[0, -0.12, s * 1.1]} rotation-y={s * 0.3} material={own.body}>
              <boxGeometry args={[0.85, 0.06, 2.1]} />
            </mesh>
            <mesh position={[0.35, -0.32, s * 0.95]} rotation-z={Math.PI / 2} material={mats.cloth}>
              <cylinderGeometry args={[0.13, 0.11, 0.6, 12]} />
            </mesh>
          </group>
        ))}
        <mesh position={[-1.95, 0.55, 0]} rotation-z={-0.4} material={mats.cloth}>
          <boxGeometry args={[0.7, 0.85, 0.06]} />
        </mesh>
        <mesh position={[-2, 0.1, 0]} material={own.body}>
          <boxGeometry args={[0.45, 0.05, 1.4]} />
        </mesh>
      </group>

      {/* Control tower */}
      <group position={[2.3, 5.25, -1.6]}>
        <mesh position={[0, 0.8, 0]} material={m.sandstone}>
          <cylinderGeometry args={[0.45, 0.55, 1.6, 12]} />
        </mesh>
        <mesh position={[0, 1.8, 0]} material={own.glass}>
          <cylinderGeometry args={[0.62, 0.5, 0.45, 12]} />
        </mesh>
        <mesh position={[0, 2.05, 0]} geometry={onionGeo(0.62, 0.8)} material={m.marble} />
        <Finial position={[0, 2.8, 0]} scale={0.6} />
      </group>
    </Roof>
  )
}
