import { useMemo } from 'react'
import * as THREE from 'three'
import type { DeviceTier } from '../../hooks/useDeviceTier'
import { useMats } from '../materials'
import { mat4, seededRandom, useDisposeOnUnmount } from '../utils'
import { Instances, walkToClicked } from './Instances'
import { TOWERS } from './layout'

/**
 * Glass-and-steel towers round the old centre and beyond the gates. Windows are one shared texture;
 * every part is instanced, so the whole skyline is a handful of draw calls.
 */
export default function Towers({ tier }: { tier: DeviceTier }) {
  const { city } = useMats()
  const own = useMemo(
    () => ({
      box: new THREE.BoxGeometry(1, 1, 1),
      disc: new THREE.CylinderGeometry(1, 1, 1, 24),
      ring: new THREE.TorusGeometry(1, 0.07, 6, 32).rotateX(Math.PI / 2),
      mast: new THREE.CylinderGeometry(0.12, 0.35, 1, 6).translate(0, 0.5, 0),
      ball: new THREE.SphereGeometry(0.55, 8, 6),
    }),
    [],
  )
  useDisposeOnUnmount(own)

  const data = useMemo(() => {
    const rand = seededRandom(19)
    const inner = { m: [] as THREE.Matrix4[], c: [] as string[] }
    const outer = { m: [] as THREE.Matrix4[], c: [] as string[] }
    const roofs: THREE.Matrix4[] = []
    const gardens: THREE.Matrix4[] = []
    const pads: THREE.Matrix4[] = []
    const padRings: THREE.Matrix4[] = []
    const masts: THREE.Matrix4[] = []
    const beacons: THREE.Matrix4[] = []
    const cyan: THREE.Matrix4[] = []
    const saffron: THREE.Matrix4[] = []

    TOWERS.forEach((t, i) => {
      // Phones and tablets get a thinner skyline.
      if (t.outer && ((tier === 'mobile' && i % 2) || (tier === 'tablet' && i % 3 === 0))) return
      const list = t.outer ? outer : inner
      let { w, d } = t
      const push = (y0: number, y1: number) => {
        list.m.push(mat4([t.x, (y0 + y1) / 2, t.z], 0, [w, y1 - y0, d]))
        list.c.push(t.tint)
      }
      // Taller towers step in once or twice on the way up.
      let y = 0
      const steps = t.h > 46 ? 2 : t.h > 20 ? 1 : 0
      for (let k = 0; k < steps; k++) {
        const top = t.h * (k === 0 ? 0.55 + rand() * 0.12 : 0.82 + rand() * 0.06)
        push(y, top)
        y = top
        w *= 0.78
        d *= 0.78
      }
      push(y, t.h)

      // Parapet slab hides the box edge and gives the roof some depth.
      roofs.push(mat4([t.x, t.h + 0.2, t.z], 0, [w + 0.35, 0.4, d + 0.35]))
      if (t.crown) {
        const rim = t.crown === 'cyan' ? cyan : saffron
        for (const s of [1, -1]) {
          rim.push(mat4([t.x, t.h + 0.2, t.z + s * (d / 2 + 0.2)], 0, [w + 0.6, 0.22, 0.14]))
          rim.push(mat4([t.x + s * (w / 2 + 0.2), t.h + 0.2, t.z], 0, [0.14, 0.22, d + 0.6]))
        }
      }
      const top = t.h + 0.4
      if (t.roof === 'garden') {
        for (let k = 0; k < 4; k++) {
          const s = 0.9 + rand() * 1.1
          gardens.push(mat4([t.x + (rand() - 0.5) * w * 0.6, top + s * 0.35, t.z + (rand() - 0.5) * d * 0.6], rand() * 3, [s * 1.5, s * 0.8, s * 1.3]))
        }
      } else if (t.roof === 'helipad') {
        const r = Math.min(w, d) * 0.38
        pads.push(mat4([t.x, top + 0.12, t.z], 0, [r, 0.24, r]))
        padRings.push(mat4([t.x, top + 0.28, t.z], 0, r * 0.8))
      } else if (t.roof === 'mast') {
        const h = 5 + t.h * 0.1
        masts.push(mat4([t.x, top, t.z], 0, [1, h, 1]))
        beacons.push(mat4([t.x, top + h, t.z]))
      }
    })
    return { inner, outer, roofs, gardens, pads, padRings, masts, beacons, cyan, saffron }
  }, [tier])

  return (
    <group>
      <Instances geometry={own.box} material={city.glass} matrices={data.inner.m} colors={data.inner.c} onClick={walkToClicked} />
      <Instances geometry={own.box} material={city.glass} matrices={data.outer.m} colors={data.outer.c} shadows={false} />
      <Instances geometry={own.box} material={city.concrete} matrices={data.roofs} shadows={false} receive />
      <Instances geometry={own.box} material={city.garden} matrices={data.gardens} shadows={false} receive />
      <Instances geometry={own.disc} material={city.asphalt} matrices={data.pads} shadows={false} receive />
      <Instances geometry={own.ring} material={city.neonSaffron} matrices={data.padRings} shadows={false} />
      <Instances geometry={own.mast} material={city.steel} matrices={data.masts} shadows={false} />
      <Instances geometry={own.ball} material={city.aviation} matrices={data.beacons} shadows={false} />
      <Instances geometry={own.box} material={city.neonCyan} matrices={data.cyan} shadows={false} />
      <Instances geometry={own.box} material={city.neonSaffron} matrices={data.saffron} shadows={false} />
    </group>
  )
}
