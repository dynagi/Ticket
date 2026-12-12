import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { PALACE_Z } from './world/layout'
import { useMats } from './materials'
import Merged from './Merged'
import { Chhatri, Finial } from './parts'
import { archGeo, fillInstances, mat4, onionGeo } from './utils'

const TORUS_HALF = Math.PI

/** The royal palace at the head of Royal Street: the old city's landmark, floodlit against the towers. */
export default function Palace() {
  return (
    <group position={[0, 0, PALACE_Z]}>
      <Merged>
        <PalaceParts />
      </Merged>
    </group>
  )
}

function PalaceParts() {
  const m = useMats()

  const merlons = useRef<THREE.InstancedMesh>(null)
  const windows = useRef<THREE.InstancedMesh>(null)
  const merlonMatrices = useMemo(() => {
    const out: THREE.Matrix4[] = []
    for (let x = -22.4; x <= 22.4; x += 1.25) if (Math.abs(x) > 6.8) out.push(mat4([x, 9.55, 1.75]))
    return out
  }, [])
  const windowMatrices = useMemo(() => {
    const out: THREE.Matrix4[] = []
    for (let x = -21; x <= 21; x += 3) if (Math.abs(x) > 8) out.push(mat4([x, 2.1, 2.02]))
    return out
  }, [])

  useLayoutEffect(() => {
    if (merlons.current) fillInstances(merlons.current, merlonMatrices)
    if (windows.current) fillInstances(windows.current, windowMatrices)
  }, [merlonMatrices, windowMatrices])

  const jharokhaX = [-9.6, -15.2, -19.6, 9.6, 15.2, 19.6]

  return (
    <group>
      {/* Terrace and long wall */}
      <mesh position={[0, 0.6, 0]} material={m.sandstoneWide}>
        <boxGeometry args={[60, 1.2, 12]} />
      </mesh>
      <mesh position={[0, 5.2, 0]} material={m.sandstoneWide}>
        <boxGeometry args={[46, 8, 4]} />
      </mesh>
      <mesh position={[0, 9.25, 0]} material={m.gold}>
        <boxGeometry args={[46.4, 0.18, 4.3]} />
      </mesh>
      <mesh position={[0, 9.4, 0]} material={m.city.neonSaffron}>
        <boxGeometry args={[46.5, 0.1, 4.4]} />
      </mesh>
      <mesh position={[0, 1.15, 6.02]} material={m.city.neonCyan}>
        <boxGeometry args={[60, 0.08, 0.06]} />
      </mesh>
      <instancedMesh ref={merlons} args={[undefined, m.carved, merlonMatrices.length]}>
        <boxGeometry args={[0.6, 0.7, 0.4]} />
      </instancedMesh>
      <instancedMesh ref={windows} args={[archGeo(1.1, 2.1), m.city.window, windowMatrices.length]} />

      {/* Jharokha balconies along the wall */}
      {jharokhaX.map((x) => (
        <group key={x} position={[x, 6, 2.4]}>
          <mesh position={[0, -0.95, 0]} material={m.gold}>
            <boxGeometry args={[2.3, 0.18, 1.15]} />
          </mesh>
          <mesh material={m.marble}>
            <boxGeometry args={[2, 1.7, 0.9]} />
          </mesh>
          <mesh position={[0, -0.1, 0.46]} geometry={archGeo(0.9, 1.1)} material={m.city.window} />
          <mesh position={[0, 0.9, 0]} geometry={onionGeo(0.85, 1.1)} material={m.marble} />
          <Finial position={[0, 1.95, 0]} scale={0.7} />
        </group>
      ))}

      {/* Central gate tower */}
      <group position={[0, 0, 0.5]}>
        <mesh position={[0, 8.7, 0]} material={m.sandstoneWide}>
          <boxGeometry args={[13, 15, 7]} />
        </mesh>
        <mesh position={[0, 1.2, 3.52]} geometry={archGeo(5, 8.5)}>
          <primitive object={m.shade} attach="material" />
        </mesh>
        <mesh position={[0, 7.2, 3.56]} material={m.gold}>
          <torusGeometry args={[2.5, 0.17, 8, 32, TORUS_HALF]} />
        </mesh>
        {[-2.5, 2.5].map((x) => (
          <mesh key={x} position={[x, 4.2, 3.56]} material={m.gold}>
            <boxGeometry args={[0.32, 6, 0.12]} />
          </mesh>
        ))}
        {[9.6, 15.5].map((y) => (
          <mesh key={y} position={[0, y, 0]} material={m.gold}>
            <boxGeometry args={[13.2, 0.25, 7.2]} />
          </mesh>
        ))}
        {/* Balcony above the gate */}
        <group position={[0, 12.4, 3.9]}>
          <mesh material={m.marble}>
            <boxGeometry args={[6, 2.2, 1.2]} />
          </mesh>
          {[-1.8, 0, 1.8].map((x) => (
            <group key={x}>
              <mesh position={[x, -0.2, 0.61]} geometry={archGeo(1.1, 1.4)} material={m.city.window} />
              <mesh position={[x, 1.1, 0]} geometry={onionGeo(0.6, 0.9)} material={m.marble} />
            </group>
          ))}
        </group>
        {/* Great dome */}
        <mesh position={[0, 16.8, 0]} material={m.carved}>
          <cylinderGeometry args={[3.6, 3.8, 1.2, 32]} />
        </mesh>
        <mesh position={[0, 17.45, 0]} rotation-x={Math.PI / 2} material={m.city.neonCyan}>
          <torusGeometry args={[4.35, 0.07, 6, 48]} />
        </mesh>
        <mesh position={[0, 17.4, 0]} geometry={onionGeo(4.2, 6.2, 40)} material={m.gold} />
        <Finial position={[0, 23.5, 0]} scale={2.2} />
        {[
          [-5.6, -2.6],
          [5.6, -2.6],
          [-5.6, 2.6],
          [5.6, 2.6],
        ].map(([x, z]) => (
          <Chhatri key={`${x}${z}`} position={[x, 16.2, z]} scale={1.7} />
        ))}
      </group>

      {/* Pavilions on the wall */}
      {[-12.5, 12.5].map((x) => (
        <group key={x} position={[x, 9.2, 0]}>
          <mesh position={[0, 1.6, 0]} material={m.sandstone}>
            <boxGeometry args={[5, 3.2, 4.4]} />
          </mesh>
          {[-1.5, 0, 1.5].map((ax) => (
            <mesh key={ax} position={[ax, 0.3, 2.21]} geometry={archGeo(1, 2.2)} material={m.shade} />
          ))}
          <mesh position={[0, 3.2, 0]} geometry={onionGeo(2.2, 3.2)} material={m.marble} />
          <Finial position={[0, 6.3, 0]} scale={1.2} />
        </group>
      ))}

      {/* Round corner towers */}
      {[-23, 23].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 8.2, 0]} material={m.sandstoneWide}>
            <cylinderGeometry args={[3.2, 3.5, 14, 24]} />
          </mesh>
          {[6, 11.2].map((y) => (
            <mesh key={y} position={[0, y, 0]} rotation-x={Math.PI / 2} material={m.gold}>
              <torusGeometry args={[3.3, 0.13, 6, 32]} />
            </mesh>
          ))}
          <mesh position={[0, 15.7, 0]} material={m.carved}>
            <cylinderGeometry args={[2.8, 3.2, 1, 24]} />
          </mesh>
          <mesh position={[0, 16.2, 0]} geometry={onionGeo(3, 4.6)} material={m.marble} />
          <Finial position={[0, 20.6, 0]} scale={1.4} />
        </group>
      ))}
    </group>
  )
}
