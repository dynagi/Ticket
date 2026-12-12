import { useMemo, useRef } from 'react'
import { useFrame } from '../cityFrame'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { dayLive } from '../../store/useDayNight'
import { useMats } from '../materials'
import { mat4, useDisposeOnUnmount } from '../utils'
import { Instances } from './Instances'
import { LAMPS } from '../../city/buildings'

const HEIGHT = 5.6
const REACH = 1.5

/**
 * Slim street lamps. Their glow and the pool of light on the road are drawn; only the few nearest
 * the camera carry a real light.
 */
export default function StreetLamps({ lights }: { lights: number }) {
  const { city } = useMats()
  const refs = useRef<(THREE.PointLight | null)[]>([])

  const own = useMemo(
    () => ({
      // Pole plus an arm reaching over the road along local +z.
      post: mergeGeometries([
        new THREE.CylinderGeometry(0.05, 0.09, HEIGHT, 8).translate(0, HEIGHT / 2, 0),
        new THREE.BoxGeometry(0.07, 0.07, REACH).translate(0, HEIGHT - 0.04, REACH / 2),
      ]),
      head: new THREE.BoxGeometry(0.22, 0.06, 0.85).translate(0, HEIGHT - 0.11, REACH - 0.25),
      pool: new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2).translate(0, 0.045, REACH - 0.2),
    }),
    [],
  )
  useDisposeOnUnmount(own)

  const matrices = useMemo(() => LAMPS.map((l) => mat4(l.position, Math.atan2(l.out[0], l.out[1]))), [])
  const heads = useMemo(
    () => LAMPS.map((l) => new THREE.Vector3(l.position[0] + l.out[0] * REACH, HEIGHT - 0.5, l.position[2] + l.out[1] * REACH)),
    [],
  )
  const pick = useRef({ next: 0, ids: [] as number[], dist: new Float32Array(LAMPS.length) })

  useFrame(({ clock, camera }) => {
    if (lights === 0) return
    const p = pick.current
    const t = clock.elapsedTime
    if (t >= p.next) {
      p.next = t + 0.4
      for (let i = 0; i < heads.length; i++) p.dist[i] = Math.hypot(heads[i].x - camera.position.x, heads[i].z - camera.position.z)
      // Pick the nearest few without sorting the whole list.
      for (let k = 0; k < lights; k++) {
        let best = -1
        for (let i = 0; i < heads.length; i++) if (p.dist[i] >= 0 && (best < 0 || p.dist[i] < p.dist[best])) best = i
        p.ids[k] = best
        p.dist[best] = -1
      }
    }
    for (let k = 0; k < lights; k++) {
      const l = refs.current[k]
      if (!l || p.ids[k] === undefined) continue
      l.position.copy(heads[p.ids[k]])
      l.intensity = 60 * dayLive.glow
    }
  })

  return (
    <group>
      <Instances geometry={own.post} material={city.steel} matrices={matrices} />
      <Instances geometry={own.head} material={city.lamp} matrices={matrices} shadows={false} />
      <Instances geometry={own.pool} material={city.lightPool} matrices={matrices} shadows={false} />
      {Array.from({ length: lights }, (_, i) => (
        <pointLight
          key={i}
          ref={(l) => {
            refs.current[i] = l
          }}
          color="#ffcf94"
          intensity={0}
          distance={20}
          decay={1.8}
        />
      ))}
    </group>
  )
}
