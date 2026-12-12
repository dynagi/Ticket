import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Vec3 } from '../../data/categories'
import { useMats } from '../materials'
import { Chhatri, Finial } from '../parts'
import { archGeo, mat4, onionGeo, useCastShadows, useDisposeOnUnmount } from '../utils'
import { Instances } from './Instances'
import { GATES, WALL } from './layout'

const H = 8
const T = 3
const GATE_GAP = 9

/** Pink-sandstone city wall with round bastions, battlements and three great gates. */
export default function CityWall() {
  const m = useMats()
  const own = useMemo(() => {
    const pink = m.sandstoneWide.clone()
    pink.color = new THREE.Color('#f0a993')
    return {
      pink,
      box: new THREE.BoxGeometry(1, 1, 1),
      bastionGeo: new THREE.CylinderGeometry(3.3, 3.7, H + 1.5, 20),
      capGeo: new THREE.CylinderGeometry(3.6, 3.4, 0.6, 20),
    }
  }, [m])
  useDisposeOnUnmount({ a: own.pink, b: own.box, c: own.bastionGeo, d: own.capGeo })

  const data = useMemo(() => {
    const walls: THREE.Matrix4[] = []
    const merlons: THREE.Matrix4[] = []
    const bastions: THREE.Matrix4[] = []
    const caps: THREE.Matrix4[] = []
    // Each side: a line at distance WALL, broken where a gate stands.
    const sides: { axis: 'x' | 'z'; at: number; gate: boolean }[] = [
      { axis: 'x', at: -WALL, gate: false },
      { axis: 'x', at: WALL, gate: true },
      { axis: 'z', at: WALL, gate: true },
      { axis: 'z', at: -WALL, gate: true },
    ]
    for (const s of sides) {
      const spans: [number, number][] = s.gate ? [[-WALL, -GATE_GAP], [GATE_GAP, WALL]] : [[-WALL, WALL]]
      for (const [a, b] of spans) {
        const mid = (a + b) / 2
        const len = b - a
        // axis 'x' means the wall runs along x at z = at.
        const pos: Vec3 = s.axis === 'x' ? [mid, H / 2, s.at] : [s.at, H / 2, mid]
        walls.push(mat4(pos, 0, s.axis === 'x' ? [len, H, T] : [T, H, len]))
        for (let u = a + 0.6; u < b - 0.4; u += 1.6) {
          for (const off of [-T / 2 + 0.25, T / 2 - 0.25]) {
            merlons.push(mat4(s.axis === 'x' ? [u, H + 0.45, s.at + off] : [s.at + off, H + 0.45, u], 0, [0.8, 0.9, 0.5]))
          }
        }
      }
      for (let u = -WALL; u <= WALL; u += WALL / 3) {
        if (s.gate && Math.abs(u) < GATE_GAP + 4) continue
        const p: Vec3 = s.axis === 'x' ? [u, (H + 1.5) / 2, s.at] : [s.at, (H + 1.5) / 2, u]
        bastions.push(mat4(p))
        caps.push(mat4([p[0], H + 1.8, p[2]]))
      }
    }
    return { walls, merlons, bastions, caps }
  }, [])

  return (
    <group>
      <Instances geometry={own.box} material={own.pink} matrices={data.walls} />
      <Instances geometry={own.box} material={own.pink} matrices={data.merlons} shadows={false} />
      <Instances geometry={own.bastionGeo} material={own.pink} matrices={data.bastions} />
      <Instances geometry={own.capGeo} material={m.carved} matrices={data.caps} />
      {GATES.map((g, i) => (
        <Gate key={i} position={g.position} rotationY={g.rotationY} pink={own.pink} />
      ))}
    </group>
  )
}

/** A Jaipur-style city gate. Local +z faces into the city. */
function Gate({ position, rotationY, pink }: { position: Vec3; rotationY: number; pink: THREE.Material }) {
  const m = useMats()
  const root = useRef<THREE.Group>(null)
  useCastShadows(root)
  return (
    <group ref={root} position={position} rotation-y={rotationY}>
      {/* Central block with the arch, open on both faces */}
      <mesh position={[0, 6.5, 0]} material={pink}>
        <boxGeometry args={[11, 13, 5]} />
      </mesh>
      {[1, -1].map((s) => (
        <group key={s} rotation-y={s > 0 ? 0 : Math.PI}>
          <mesh position={[0, 0.02, 2.52]} geometry={archGeo(5.2, 8.4)} material={m.shade} />
          <mesh position={[0, 5.8, 2.56]} material={m.gold}>
            <torusGeometry args={[2.6, 0.16, 8, 32, Math.PI]} />
          </mesh>
          {[-2.6, 2.6].map((x) => (
            <mesh key={x} position={[x, 2.9, 2.56]} material={m.carved}>
              <boxGeometry args={[0.4, 5.8, 0.2]} />
            </mesh>
          ))}
          {/* Jharokha above the arch */}
          <group position={[0, 10.3, 2.9]}>
            <mesh position={[0, -0.9, 0]} material={m.carved}>
              <boxGeometry args={[4.2, 0.2, 1]} />
            </mesh>
            <mesh material={m.marble}>
              <boxGeometry args={[3.8, 1.6, 0.8]} />
            </mesh>
            {[-1.2, 0, 1.2].map((x) => (
              <group key={x}>
                <mesh position={[x, -0.55, 0.41]} geometry={archGeo(0.75, 1.1)} material={m.windowGlow} />
                <mesh position={[x, 0.8, 0]} geometry={onionGeo(0.45, 0.7)} material={m.marble} />
              </group>
            ))}
          </group>
        </group>
      ))}
      <mesh position={[0, 13.2, 0]} material={m.carved}>
        <boxGeometry args={[11.6, 0.4, 5.6]} />
      </mesh>
      <Chhatri position={[-3.8, 13.4, 0]} scale={1.6} />
      <Chhatri position={[3.8, 13.4, 0]} scale={1.6} />
      <mesh position={[0, 13.4, 0]} geometry={onionGeo(1.6, 2.6)} material={m.marble} />
      <Finial position={[0, 15.9, 0]} scale={1.2} />

      {/* Flanking towers */}
      {[-7.5, 7.5].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 7.5, 0]} material={pink}>
            <cylinderGeometry args={[2.6, 3, 15, 16]} />
          </mesh>
          <mesh position={[0, 15.2, 0]} material={m.carved}>
            <cylinderGeometry args={[2.9, 2.7, 0.5, 16]} />
          </mesh>
          <mesh position={[0, 15.4, 0]} geometry={onionGeo(2.1, 3)} material={m.marble} />
          <Finial position={[0, 18.3, 0]} scale={1} />
        </group>
      ))}
    </group>
  )
}
