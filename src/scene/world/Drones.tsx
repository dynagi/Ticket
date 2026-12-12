import { useMemo, useRef } from 'react'
import { useFrame } from '../cityFrame'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { dayLive } from '../../store/useDayNight'
import { useMats } from '../materials'
import { AVENUES } from '../../city/plan'
import { seededRandom, useDisposeOnUnmount } from '../utils'

/** Delivery drones drifting up and down the avenues. Their lights blink at night and are off by day. */
export default function Drones({ count }: { count: number }) {
  const { city } = useMats()
  const bodies = useRef<THREE.InstancedMesh>(null)
  const lights = useRef<THREE.InstancedMesh>(null)

  const own = useMemo(() => {
    const rotors = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) =>
      new THREE.CylinderGeometry(0.42, 0.42, 0.05, 10).translate(x * 0.75, 0.14, z * 0.75),
    )
    const arms = [Math.PI / 4, -Math.PI / 4].map((a) => new THREE.BoxGeometry(2.1, 0.09, 0.12).rotateY(a))
    return {
      body: mergeGeometries([new THREE.BoxGeometry(0.75, 0.3, 0.55), ...arms, ...rotors]),
      light: new THREE.SphereGeometry(0.2, 8, 6).translate(0, -0.25, 0),
      glow: new THREE.MeshBasicMaterial(),
    }
  }, [])
  useDisposeOnUnmount(own)

  const paths = useMemo(() => {
    const rand = seededRandom(61)
    return Array.from({ length: count }, (_, i) => ({
      // They keep to the open air over the avenues, above the metro and below the rooftops.
      x: AVENUES[(i * 2 + 2) % AVENUES.length],
      z: (rand() - 0.5) * 60,
      y: 20 + rand() * 14,
      rx: 2 + rand() * 4,
      rz: 40 + rand() * 70,
      speed: (0.05 + rand() * 0.06) * (rand() < 0.5 ? 1 : -1),
      phase: rand() * 6.28,
    }))
  }, [count])

  const tmp = useMemo(
    () => ({
      m: new THREE.Matrix4(),
      p: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      s: new THREE.Vector3(1.3, 1.3, 1.3),
      up: new THREE.Vector3(0, 1, 0),
      c: new THREE.Color(),
    }),
    [],
  )
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (!bodies.current || !lights.current) return
    for (let i = 0; i < paths.length; i++) {
      const d = paths[i]
      const a = d.phase + t * d.speed
      tmp.p.set(d.x + Math.cos(a) * d.rx, d.y + Math.sin(t * 0.6 + d.phase) * 0.8, d.z + Math.sin(a) * d.rz)
      tmp.q.setFromAxisAngle(tmp.up, -a)
      tmp.m.compose(tmp.p, tmp.q, tmp.s)
      bodies.current.setMatrixAt(i, tmp.m)
      lights.current.setMatrixAt(i, tmp.m)
      const on = (Math.sin(t * 5 + d.phase * 3) > 0.2 ? 5 : 0.4) * dayLive.glow
      if (i % 2) tmp.c.setRGB(0.12 + on, 0.1 + on * 0.18, 0.1 + on * 0.2)
      else tmp.c.setRGB(0.1 + on * 0.2, 0.12 + on, 0.12 + on * 0.85)
      lights.current.setColorAt(i, tmp.c)
    }
    bodies.current.instanceMatrix.needsUpdate = true
    lights.current.instanceMatrix.needsUpdate = true
    if (lights.current.instanceColor) lights.current.instanceColor.needsUpdate = true
  })

  if (count === 0) return null
  return (
    <group>
      <instancedMesh ref={bodies} args={[own.body, city.steel, count]} frustumCulled={false} />
      <instancedMesh ref={lights} args={[own.light, own.glow, count]} frustumCulled={false} />
    </group>
  )
}
