import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useMats } from '../materials'
import { mat4, useDisposeOnUnmount } from '../utils'
import { Instances } from './Instances'
import { RAIL, RAIL_LENGTH, RAIL_PILLARS, railAt } from './layout'

const CARS = 4
const CAR_GAP = 4.3
const SPEED = 9

/** A closed band that follows the loop: a flat strip between two offsets and two heights. */
function sweep(left: number, right: number, bottom: number, top: number) {
  const N = 160
  const profile = [[left, top], [right, top], [right, bottom], [left, bottom]]
  const at = { x: 0, z: 0, yaw: 0 }
  const positions: number[] = []
  const index: number[] = []
  // Each face gets its own vertices so edges stay crisp.
  for (let f = 0; f < 4; f++) {
    const start = positions.length / 3
    for (let i = 0; i <= N; i++) {
      railAt((i / N) * RAIL_LENGTH, at)
      for (const [off, y] of [profile[f], profile[(f + 1) % 4]]) {
        positions.push(at.x + Math.cos(at.yaw) * off, y, at.z - Math.sin(at.yaw) * off)
      }
    }
    for (let i = 0; i < N; i++) {
      const p = start + i * 2
      index.push(p, p + 2, p + 1, p + 1, p + 2, p + 3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Raised loop track over the side lanes with a pod train that never stops. */
export default function SkyRail() {
  const { city } = useMats()
  const cars = useRef<THREE.InstancedMesh>(null)
  const glass = useRef<THREE.InstancedMesh>(null)

  const own = useMemo(() => {
    const y = RAIL.height
    return {
      deck: sweep(-0.95, 0.95, y - 0.55, y),
      glowL: sweep(-1.02, -0.93, y - 0.32, y - 0.14),
      glowR: sweep(0.93, 1.02, y - 0.32, y - 0.14),
      box: new THREE.BoxGeometry(1, 1, 1),
      car: new THREE.CapsuleGeometry(0.85, 2.3, 6, 14).rotateX(Math.PI / 2).translate(0, 0.95, 0),
      band: new THREE.CapsuleGeometry(0.87, 1.9, 6, 14).rotateX(Math.PI / 2).scale(1, 0.42, 1).translate(0, 1.12, 0),
    }
  }, [])
  useDisposeOnUnmount(own)

  const pillars = useMemo(() => {
    const legs: THREE.Matrix4[] = []
    const beams: THREE.Matrix4[] = []
    for (const p of RAIL_PILLARS) {
      const base = mat4(p.position, p.rotationY)
      for (const s of [1, -1]) legs.push(base.clone().multiply(mat4([s * 2.2, (RAIL.height - 0.9) / 2, 0], 0, [0.36, RAIL.height - 0.9, 0.5])))
      beams.push(base.clone().multiply(mat4([0, RAIL.height - 0.85, 0], 0, [4.9, 0.6, 0.6])))
    }
    return { legs, beams }
  }, [])

  const tmp = useMemo(
    () => ({
      at: { x: 0, z: 0, yaw: 0 },
      m: new THREE.Matrix4(),
      p: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      one: new THREE.Vector3(1, 1, 1),
      up: new THREE.Vector3(0, 1, 0),
    }),
    [],
  )
  useFrame(({ clock }) => {
    if (!cars.current || !glass.current) return
    for (let i = 0; i < CARS; i++) {
      railAt(clock.elapsedTime * SPEED - i * CAR_GAP, tmp.at)
      tmp.p.set(tmp.at.x, RAIL.height, tmp.at.z)
      tmp.q.setFromAxisAngle(tmp.up, tmp.at.yaw)
      tmp.m.compose(tmp.p, tmp.q, tmp.one)
      cars.current.setMatrixAt(i, tmp.m)
      glass.current.setMatrixAt(i, tmp.m)
    }
    cars.current.instanceMatrix.needsUpdate = true
    glass.current.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      <mesh geometry={own.deck} material={city.track} castShadow />
      <mesh geometry={own.glowL} material={city.neonCyan} />
      <mesh geometry={own.glowR} material={city.neonCyan} />
      <Instances geometry={own.box} material={city.concrete} matrices={pillars.legs} />
      <Instances geometry={own.box} material={city.concrete} matrices={pillars.beams} shadows={false} />
      {/* The train moves all round the loop, so it's never culled by where it started. */}
      <instancedMesh ref={cars} args={[own.car, city.pod, CARS]} castShadow frustumCulled={false} />
      <instancedMesh ref={glass} args={[own.band, city.podGlass, CARS]} frustumCulled={false} />
    </group>
  )
}
