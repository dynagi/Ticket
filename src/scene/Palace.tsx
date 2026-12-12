import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { PALACE_Z, WALL } from './world/layout'
import { useMats } from './materials'
import { Chhatri, Finial } from './parts'
import { archGeo, fillInstances, mat4, onionGeo, seededRandom, useCastShadows } from './utils'

const TORUS_HALF = Math.PI

/** The royal palace that closes the far side of the marketplace. */
export default function Palace() {
  const m = useMats()
  const root = useRef<THREE.Group>(null)
  useCastShadows(root)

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
    <group ref={root} position={[0, 0, PALACE_Z]}>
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
      <instancedMesh ref={merlons} args={[undefined, m.carved, merlonMatrices.length]}>
        <boxGeometry args={[0.6, 0.7, 0.4]} />
      </instancedMesh>
      <instancedMesh ref={windows} args={[archGeo(1.1, 2.1), m.windowGlow, windowMatrices.length]} />

      {/* Jharokha balconies along the wall */}
      {jharokhaX.map((x) => (
        <group key={x} position={[x, 6, 2.4]}>
          <mesh position={[0, -0.95, 0]} material={m.gold}>
            <boxGeometry args={[2.3, 0.18, 1.15]} />
          </mesh>
          <mesh material={m.marble}>
            <boxGeometry args={[2, 1.7, 0.9]} />
          </mesh>
          <mesh position={[0, -0.1, 0.46]} geometry={archGeo(0.9, 1.1)} material={m.windowGlow} />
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
          <meshStandardMaterial color="#2a1309" emissive="#ff8a3a" emissiveIntensity={0.18} />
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
              <mesh position={[x, -0.2, 0.61]} geometry={archGeo(1.1, 1.4)} material={m.windowGlow} />
              <mesh position={[x, 1.1, 0]} geometry={onionGeo(0.6, 0.9)} material={m.marble} />
            </group>
          ))}
        </group>
        {/* Great dome */}
        <mesh position={[0, 16.8, 0]} material={m.carved}>
          <cylinderGeometry args={[3.6, 3.8, 1.2, 32]} />
        </mesh>
        <mesh position={[0, 17.4, 0]} geometry={onionGeo(4.2, 6.2, 40)} material={m.marble} />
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

/** Distant rooftops and domes fading into the haze, to give the city depth. */
export function CityBackdrop() {
  const houses = useRef<THREE.InstancedMesh>(null)
  const domes = useRef<THREE.InstancedMesh>(null)

  const data = useMemo(() => {
    const rand = seededRandom(7)
    const tones = ['#d9a374', '#c98d5f', '#e3b285', '#b97c52', '#e8c39a']
    const houseM: THREE.Matrix4[] = []
    const houseC: string[] = []
    const domeM: THREE.Matrix4[] = []
    for (let i = 0; i < 170; i++) {
      // A ring of suburbs outside the city wall, fading into the haze.
      const deg = rand() * 360
      const r = 118 + rand() * 70
      const a = (deg * Math.PI) / 180
      const x = r * Math.sin(a)
      const z = -r * Math.cos(a)
      const w = 4 + rand() * 5
      const h = 2.5 + rand() * 6
      const d = 4 + rand() * 4
      // Keep clear of the wall, its corners and the open ground in front of each gate.
      if (Math.max(Math.abs(x), Math.abs(z)) < WALL + 10) continue
      if (Math.min(Math.abs(x), Math.abs(z)) < 16 && Math.max(Math.abs(x), Math.abs(z)) < WALL + 30) continue
      houseM.push(mat4([x, h / 2, z], -a, [w, h, d]))
      houseC.push(tones[Math.floor(rand() * tones.length)])
      if (rand() < 0.3) domeM.push(mat4([x, h, z], 0, [w * 0.35, w * 0.45, w * 0.35]))
    }
    return { houseM, houseC, domeM }
  }, [])

  useLayoutEffect(() => {
    if (houses.current) fillInstances(houses.current, data.houseM, data.houseC)
    if (domes.current) fillInstances(domes.current, data.domeM)
  }, [data])

  return (
    <group>
      <instancedMesh ref={houses} args={[undefined, undefined, data.houseM.length]} receiveShadow>
        <boxGeometry />
        <meshStandardMaterial roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={domes} args={[onionGeo(1, 1, 16), undefined, data.domeM.length]}>
        <meshStandardMaterial color="#f1e2cf" roughness={0.5} />
      </instancedMesh>
    </group>
  )
}
