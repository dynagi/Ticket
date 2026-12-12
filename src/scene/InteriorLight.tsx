import { useMemo, useRef } from 'react'
import { useFrame } from './cityFrame'
import * as THREE from 'three'
import { CATEGORIES, FLAGSHIP, shopLocalToWorld } from '../data/categories'
import { cine } from '../intro/live'
import { interiorLive } from './skyColors'

const RANGE = 32

/**
 * Shop interiors sit in the shade of their ceilings, so one warm light follows the camera into
 * whichever flagship is nearest. The welcome film borrows it for its other dim places: adding or
 * removing a light would stall the picture while every material is prepared again.
 */
export default function InteriorLight() {
  const light = useRef<THREE.PointLight>(null)
  const spots = useMemo(() => CATEGORIES.map((c) => new THREE.Vector3(...shopLocalToWorld(c, [0, FLAGSHIP.floor + 4.2, -0.5]))), [])
  useFrame(({ camera }, dt) => {
    const l = light.current
    if (!l) return
    l.distance = cine.on && cine.lamp ? 40 : 16
    if (cine.on && cine.lamp) {
      interiorLive.inside = 0
      l.position.set(...cine.lampAt)
      l.intensity = cine.lamp
      return
    }
    let best = spots[0]
    let bestD = Infinity
    for (const p of spots) {
      const d = Math.hypot(p.x - camera.position.x, p.z - camera.position.z)
      if (d < bestD) {
        bestD = d
        best = p
      }
    }
    interiorLive.inside = 1 - THREE.MathUtils.smoothstep(bestD, 5.5, 9)
    const want = bestD < RANGE ? 30 : 0
    if (l.position.distanceToSquared(best) > 1) {
      // Jump to the new shop while dark, then fade up.
      l.intensity = 0
      l.position.copy(best)
    }
    l.intensity += (want - l.intensity) * Math.min(1, dt * 3)
  })
  return <pointLight ref={light} color="#ffd2a0" intensity={0} distance={16} decay={1.6} />
}
