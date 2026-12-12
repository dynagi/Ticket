import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useMats } from '../materials'
import { Front, Roof, useShop } from '../MarketplaceBuilding'
import { Finial } from '../parts'
import { fillInstances, mat4, onionGeo, useDisposeOnUnmount } from '../utils'

const TRACK_Z = 4.85
const WHEEL_X = [-0.7, 0, 0.7]

/** Royal station: a clock tower on the roof and a steam engine shunting on the platform rails. */
export default function TrainsShop() {
  const m = useMats()
  const { mats } = useShop()
  const loco = useRef<THREE.Group>(null)
  const wheels = useRef<THREE.Group>(null)
  const puffs = useRef<THREE.Group>(null)
  const ties = useRef<THREE.InstancedMesh>(null)
  const hands = useRef<THREE.Group>(null)

  const own = useMemo(
    () => ({
      steam0: new THREE.MeshStandardMaterial({ color: '#fff4e6', transparent: true, opacity: 0.6, depthWrite: false }),
      steam1: new THREE.MeshStandardMaterial({ color: '#fff4e6', transparent: true, opacity: 0.6, depthWrite: false }),
      steam2: new THREE.MeshStandardMaterial({ color: '#fff4e6', transparent: true, opacity: 0.6, depthWrite: false }),
      lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 1.2), toneMapped: false }),
      face: new THREE.MeshStandardMaterial({ color: '#fbf3e4', emissive: '#ffe2b0', emissiveIntensity: 0.35 }),
    }),
    [],
  )
  useDisposeOnUnmount(own)

  const tieMatrices = useMemo(() => Array.from({ length: 13 }, (_, i) => mat4([-3 + i * 0.5, 0.03, TRACK_Z])), [])
  useLayoutEffect(() => {
    if (ties.current) fillInstances(ties.current, tieMatrices)
  }, [tieMatrices])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const x = Math.sin(t * 0.22) * 1.4
    if (loco.current) loco.current.position.x = x
    wheels.current?.children.forEach((w) => (w.rotation.y = -x / 0.3))
    puffs.current?.children.forEach((p, i) => {
      const u = (t * 0.45 + i / 3) % 1
      p.position.set(1.0 - u * 0.6, 1.9 + u * 1.6, 0)
      p.scale.setScalar(0.15 + u * 0.45)
      ;((p as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = 0.55 * (1 - u)
    })
    if (hands.current) hands.current.children[0].rotation.z -= dt * 0.5
  })

  return (
    <group>
      <Front>
      <group position-x={3.2}>
      {/* Rails and sleepers */}
      {[-0.32, 0.32].map((dz) => (
        <mesh key={dz} position={[0, 0.09, TRACK_Z + dz]} material={m.iron}>
          <boxGeometry args={[6.4, 0.07, 0.07]} />
        </mesh>
      ))}
      <instancedMesh ref={ties} args={[undefined, m.wood, tieMatrices.length]}>
        <boxGeometry args={[0.24, 0.06, 1]} />
      </instancedMesh>

      {/* Steam locomotive */}
      <group ref={loco} position={[0, 0, TRACK_Z]}>
        <group ref={wheels}>
          {WHEEL_X.flatMap((x) =>
            [-0.32, 0.32].map((z) => (
              <mesh key={`${x}${z}`} position={[x, 0.42, z]} rotation-x={Math.PI / 2} material={m.gold}>
                <cylinderGeometry args={[0.3, 0.3, 0.08, 14]} />
              </mesh>
            )),
          )}
        </group>
        <mesh position={[0, 0.62, 0]} material={m.iron}>
          <boxGeometry args={[2.7, 0.22, 0.8]} />
        </mesh>
        <mesh position={[0.35, 1.08, 0]} rotation-z={Math.PI / 2} material={mats.cloth}>
          <cylinderGeometry args={[0.42, 0.42, 1.7, 16]} />
        </mesh>
        {[-0.1, 0.6].map((x) => (
          <mesh key={x} position={[x, 1.08, 0]} rotation-z={Math.PI / 2} material={m.gold}>
            <cylinderGeometry args={[0.44, 0.44, 0.06, 16]} />
          </mesh>
        ))}
        <mesh position={[1.25, 1.08, 0]} rotation-z={Math.PI / 2} material={m.iron}>
          <cylinderGeometry args={[0.44, 0.44, 0.2, 16]} />
        </mesh>
        <mesh position={[1.0, 1.7, 0]} material={m.iron}>
          <cylinderGeometry args={[0.16, 0.11, 0.6, 10]} />
        </mesh>
        <mesh position={[0.25, 1.52, 0]} material={m.gold}>
          <sphereGeometry args={[0.16, 10, 8]} />
        </mesh>
        <mesh position={[-0.85, 1.25, 0]} material={mats.cloth}>
          <boxGeometry args={[0.9, 1.15, 0.9]} />
        </mesh>
        <mesh position={[-0.85, 1.86, 0]} material={m.iron}>
          <boxGeometry args={[1.1, 0.08, 1.05]} />
        </mesh>
        <mesh position={[-0.85, 1.35, 0.46]} material={own.face}>
          <boxGeometry args={[0.45, 0.4, 0.02]} />
        </mesh>
        <mesh position={[1.38, 1.3, 0]} material={own.lamp}>
          <sphereGeometry args={[0.1, 10, 8]} />
        </mesh>
        <mesh position={[1.5, 0.5, 0]} rotation-z={-0.6} material={m.iron}>
          <boxGeometry args={[0.35, 0.3, 0.75]} />
        </mesh>
        <group ref={puffs}>
          {[own.steam0, own.steam1, own.steam2].map((steam, i) => (
            <mesh key={i} material={steam}>
              <sphereGeometry args={[1, 10, 8]} />
            </mesh>
          ))}
        </group>
      </group>

      </group>
      </Front>

      {/* Station clock tower */}
      <Roof>
      <group position={[0, 5.25, -0.9]}>
        <mesh position={[0, 1.1, 0]} material={m.sandstone}>
          <boxGeometry args={[1.5, 2.2, 1.5]} />
        </mesh>
        <mesh position={[0, 1.55, 0.76]} rotation-x={Math.PI / 2} material={own.face}>
          <cylinderGeometry args={[0.55, 0.55, 0.05, 28]} />
        </mesh>
        <mesh position={[0, 1.55, 0.77]} rotation-x={Math.PI / 2} material={m.gold}>
          <torusGeometry args={[0.56, 0.05, 6, 28]} />
        </mesh>
        <group ref={hands} position={[0, 1.55, 0.8]}>
          <mesh material={m.iron}>
            <boxGeometry args={[0.04, 0.45, 0.02]} />
          </mesh>
          <mesh rotation-z={1.2} material={m.iron}>
            <boxGeometry args={[0.05, 0.3, 0.02]} />
          </mesh>
        </group>
        <mesh position={[0, 2.25, 0]} material={m.carved}>
          <boxGeometry args={[1.75, 0.15, 1.75]} />
        </mesh>
        <mesh position={[0, 2.3, 0]} geometry={onionGeo(0.85, 1.2)} material={m.marble} />
        <Finial position={[0, 3.45, 0]} scale={0.8} />
      </group>
      </Roof>
    </group>
  )
}
