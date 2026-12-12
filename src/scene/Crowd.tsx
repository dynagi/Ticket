import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from './cityFrame'
import * as THREE from 'three'
import { CROWD_PATHS, STALLS } from './world/layout'
import { fillInstances, seededRandom, useDisposeOnUnmount } from './utils'

type Walker =
  | { kind: 'circle'; r: number; speed: number; theta0: number; dir: 1 | -1 }
  | { kind: 'line'; ax: number; az: number; bx: number; bz: number; speed: number; offset: number }
  | { kind: 'idle'; x: number; z: number; heading: number }

const CLOTH = ['#c0392b', '#e67e22', '#f1c40f', '#16a085', '#2c3e50', '#8e44ad', '#d35400', '#f3e5cf', '#b03a2e', '#1f618d', '#c2185b', '#2e8b57']
const SKIN = ['#8d5524', '#a0673a', '#c68642', '#7a4a2a', '#b87a4b']
const HEADWEAR = ['#f2a922', '#c0262d', '#f6e7c8', '#ee7b22', '#7b2d8b', '#1f7a7a']
const TROUSERS = ['#f3e5cf', '#3b2a20', '#5a4636', '#e9dcc5']

/** Room left around the visitor, in metres. */
const SPACE = 2

function makeWalkers(count: number): Walker[] {
  const rand = seededRandom(42)
  const walkers: Walker[] = []
  const idle = Math.min(STALLS.length, Math.round(count * 0.15))
  for (let i = 0; i < idle; i++) {
    const s = STALLS[i % STALLS.length]
    // Stand just in front of the stall, facing it.
    const fx = Math.sin(s.rotationY)
    const fz = Math.cos(s.rotationY)
    walkers.push({ kind: 'idle', x: s.position[0] + fx * 0.95, z: s.position[2] + fz * 0.95, heading: s.rotationY + Math.PI })
  }
  // Share the rest between the walking routes; lines are long so they get most people.
  const lines = CROWD_PATHS.filter((p) => p.kind === 'line')
  const circles = CROWD_PATHS.filter((p) => p.kind === 'circle')
  let k = 0
  while (walkers.length < count) {
    const useCircle = circles.length > 0 && rand() < 0.15
    if (useCircle) {
      const c = circles[Math.floor(rand() * circles.length)] as { kind: 'circle'; r: number }
      walkers.push({ kind: 'circle', r: c.r + (rand() - 0.5) * 0.6, speed: 0.8 + rand() * 0.5, theta0: rand() * Math.PI * 2, dir: rand() < 0.5 ? 1 : -1 })
    } else {
      const l = lines[k++ % lines.length] as { kind: 'line'; a: [number, number]; b: [number, number] }
      walkers.push({ kind: 'line', ax: l.a[0], az: l.a[1], bx: l.b[0], bz: l.b[1], speed: 0.9 + rand() * 0.5, offset: rand() * 2 })
    }
  }
  return walkers
}

/** Stylised townsfolk: instanced bodies, heads, turbans and swinging legs, walking the plaza. */
export default function Crowd({ count }: { count: number }) {
  const walkers = useMemo(() => makeWalkers(count), [count])
  const body = useRef<THREE.InstancedMesh>(null)
  const head = useRef<THREE.InstancedMesh>(null)
  const wear = useRef<THREE.InstancedMesh>(null)
  const legL = useRef<THREE.InstancedMesh>(null)
  const legR = useRef<THREE.InstancedMesh>(null)

  const own = useMemo(
    () => ({
      bodyGeo: new THREE.CylinderGeometry(0.17, 0.3, 0.95, 10).translate(0, 1.0, 0),
      headGeo: new THREE.SphereGeometry(0.14, 12, 10).translate(0, 1.62, 0),
      wearGeo: new THREE.SphereGeometry(0.16, 12, 8).scale(1.08, 0.62, 1.08).translate(0, 1.72, 0),
      legGeo: new THREE.BoxGeometry(0.1, 0.55, 0.12).translate(0, -0.275, 0),
      mat: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
    }),
    [],
  )
  useDisposeOnUnmount(own)

  useLayoutEffect(() => {
    const rand = seededRandom(9)
    const pick = (list: string[]) => walkers.map(() => list[Math.floor(rand() * list.length)])
    const identity = walkers.map(() => new THREE.Matrix4())
    if (body.current) fillInstances(body.current, identity, pick(CLOTH))
    if (head.current) fillInstances(head.current, identity, pick(SKIN))
    if (wear.current) fillInstances(wear.current, identity, pick(HEADWEAR))
    const trousers = pick(TROUSERS)
    if (legL.current) fillInstances(legL.current, identity, trousers)
    if (legR.current) fillInstances(legR.current, identity, trousers)
  }, [walkers])

  const tmp = useMemo(
    () => ({
      m: new THREE.Matrix4(),
      leg: new THREE.Matrix4(),
      swing: new THREE.Matrix4(),
      hipL: new THREE.Matrix4().makeTranslation(-0.09, 0.56, 0),
      hipR: new THREE.Matrix4().makeTranslation(0.09, 0.56, 0),
      p: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      s: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
    }),
    [],
  )

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    const meshes = [body.current, head.current, wear.current, legL.current, legR.current]
    if (meshes.some((x) => !x)) return
    walkers.forEach((w, i) => {
      let x = 0
      let z = 0
      let heading = 0
      let stride = 0
      if (w.kind === 'circle') {
        const th = w.theta0 + (w.dir * w.speed * t) / w.r
        x = w.r * Math.cos(th)
        z = w.r * Math.sin(th)
        heading = Math.atan2(-Math.sin(th) * w.dir, Math.cos(th) * w.dir)
        stride = w.speed * t
      } else if (w.kind === 'line') {
        const dx = w.bx - w.ax
        const dz = w.bz - w.az
        const len = Math.hypot(dx, dz)
        const u = ((w.speed * t) / len + w.offset) % 2
        const out = u < 1
        const f = out ? u : 2 - u
        x = w.ax + dx * f
        z = w.az + dz * f
        heading = Math.atan2(dx, dz) + (out ? 0 : Math.PI)
        stride = w.speed * t
      } else {
        x = w.x
        z = w.z
        heading = w.heading + Math.sin(t * 0.4 + i) * 0.25
      }
      // People step round the visitor instead of through them.
      const ox = x - camera.position.x
      const oz = z - camera.position.z
      const gap = Math.hypot(ox, oz)
      if (gap < SPACE && gap > 0.001 && camera.position.y < 6) {
        x += (ox / gap) * (SPACE - gap)
        z += (oz / gap) * (SPACE - gap)
      }
      const walking = w.kind !== 'idle'
      const phase = stride * 4.2 + i
      const bob = walking ? Math.abs(Math.sin(phase)) * 0.04 : Math.sin(t * 1.2 + i) * 0.008
      const size = 0.9 + ((i * 37) % 10) * 0.022

      tmp.p.set(x, bob, z)
      tmp.q.setFromAxisAngle(tmp.up, heading)
      tmp.s.setScalar(size)
      tmp.m.compose(tmp.p, tmp.q, tmp.s)
      body.current!.setMatrixAt(i, tmp.m)
      head.current!.setMatrixAt(i, tmp.m)
      wear.current!.setMatrixAt(i, tmp.m)

      const swing = walking ? Math.sin(phase) * 0.55 : 0
      tmp.leg.multiplyMatrices(tmp.m, tmp.hipL).multiply(tmp.swing.makeRotationX(swing))
      legL.current!.setMatrixAt(i, tmp.leg)
      tmp.leg.multiplyMatrices(tmp.m, tmp.hipR).multiply(tmp.swing.makeRotationX(-swing))
      legR.current!.setMatrixAt(i, tmp.leg)
    })
    meshes.forEach((mesh) => (mesh!.instanceMatrix.needsUpdate = true))
  })

  const n = walkers.length
  return (
    <group>
      <instancedMesh ref={body} args={[own.bodyGeo, own.mat, n]} castShadow frustumCulled={false} />
      <instancedMesh ref={head} args={[own.headGeo, own.mat, n]} frustumCulled={false} />
      <instancedMesh ref={wear} args={[own.wearGeo, own.mat, n]} frustumCulled={false} />
      <instancedMesh ref={legL} args={[own.legGeo, own.mat, n]} frustumCulled={false} />
      <instancedMesh ref={legR} args={[own.legGeo, own.mat, n]} frustumCulled={false} />
    </group>
  )
}
