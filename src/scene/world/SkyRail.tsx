import { useMemo, useRef } from 'react'
import { useFrame } from '../cityFrame'
import * as THREE from 'three'
import { useMats } from '../materials'
import { mat4, useDisposeOnUnmount } from '../utils'
import { Instances } from './Instances'
import { RAIL, RAIL_LENGTH, RAIL_PILLARS, railAt } from '../../city/rail'

const CARS = 6
const CAR_GAP = 7.9
const SPEED = 13
/** Frame legs stand this far either side of the middle of the road. */
const LEG = 7

/** A closed band that follows the loop: a flat strip between two offsets and two heights. */
function sweep(left: number, right: number, bottom: number, top: number) {
  const N = 260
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

/** Raised metro over the avenues, with a train that never stops. */
export default function SkyRail() {
  const { city } = useMats()
  const cars = useRef<THREE.InstancedMesh>(null)
  const glass = useRef<THREE.InstancedMesh>(null)

  const own = useMemo(() => {
    const y = RAIL.height
    return {
      deck: sweep(-1.2, 1.2, y - 0.55, y),
      glowL: sweep(-1.28, -1.18, y - 0.32, y - 0.14),
      glowR: sweep(1.18, 1.28, y - 0.32, y - 0.14),
      box: new THREE.BoxGeometry(1, 1, 1),
      car: new THREE.CapsuleGeometry(1.15, 5.1, 6, 14).rotateX(Math.PI / 2).translate(0, 1.25, 0),
      band: new THREE.CapsuleGeometry(1.17, 4.7, 6, 14).rotateX(Math.PI / 2).scale(1, 0.42, 1).translate(0, 1.48, 0),
    }
  }, [])
  useDisposeOnUnmount(own)

  const pillars = useMemo(() => {
    const legs: THREE.Matrix4[] = []
    const beams: THREE.Matrix4[] = []
    for (const p of RAIL_PILLARS) {
      const base = mat4(p.position, p.rotationY)
      for (const s of [1, -1]) legs.push(base.clone().multiply(mat4([s * LEG, (RAIL.height - 0.9) / 2, 0], 0, [0.36, RAIL.height - 0.9, 0.5])))
      beams.push(base.clone().multiply(mat4([0, RAIL.height - 0.85, 0], 0, [LEG * 2 + 0.5, 0.6, 0.7])))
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
