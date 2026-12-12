import { useMemo } from 'react'
import * as THREE from 'three'
import { useMats } from '../materials'
import { archGeo, mat4, onionGeo, seededRandom, useDisposeOnUnmount } from '../utils'
import { Instances, walkToClicked } from './Instances'
import { HAVELIS } from './layout'

/** The old city behind the bazaar: blocks of havelis with arched windows, parapets, domes and water tanks. */
export default function Havelis() {
  const m = useMats()
  const own = useMemo(
    () => ({
      box: new THREE.BoxGeometry(1, 1, 1),
      window: archGeo(0.8, 1.4),
      dome: onionGeo(1, 1, 14),
      tankGeo: new THREE.CylinderGeometry(0.6, 0.6, 1.2, 10),
      body: new THREE.MeshStandardMaterial({ color: new THREE.Color(1.55, 1.45, 1.35), roughness: 0.92, map: m.sandstone.map, normalMap: m.sandstone.normalMap }),
      dark: new THREE.MeshStandardMaterial({ color: '#3a2418', roughness: 1 }),
      tank: new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.7 }),
    }),
    [m],
  )
  useDisposeOnUnmount({ a: own.box, b: own.tankGeo, c: own.body, d: own.dark, e: own.tank })

  const data = useMemo(() => {
    const rand = seededRandom(5)
    const out = {
      body: [] as THREE.Matrix4[], bodyC: [] as string[],
      crown: [] as THREE.Matrix4[],
      lit: [] as THREE.Matrix4[], dark: [] as THREE.Matrix4[],
      dome: [] as THREE.Matrix4[], drum: [] as THREE.Matrix4[], tank: [] as THREE.Matrix4[],
    }
    for (const hv of HAVELIS) {
      out.body.push(mat4([hv.x, hv.h / 2, hv.z], 0, [hv.w, hv.h, hv.d]))
      out.bodyC.push(hv.facade)
      // Parapet round the roof terrace: four low walls, so the roof keeps the house colour.
      for (const [dx, dz, sx, sz] of [[0, hv.d / 2, hv.w + 0.2, 0.25], [0, -hv.d / 2, hv.w + 0.2, 0.25], [hv.w / 2, 0, 0.25, hv.d], [-hv.w / 2, 0, 0.25, hv.d]]) {
        out.crown.push(mat4([hv.x + dx, hv.h + 0.3, hv.z + dz], 0, [sx, 0.6, sz]))
      }
      const floors = Math.floor((hv.h - 0.6) / 3.4)
      // Windows on all four faces, two per floor.
      for (let side = 0; side < 4; side++) {
        const rot = (side * Math.PI) / 2
        const nx = Math.sin(rot)
        const nz = Math.cos(rot)
        for (let k = 0; k < floors; k++) {
          for (const off of [-1.5, 1.5]) {
            const x = hv.x + nx * (hv.w / 2 + 0.02) + nz * off
            const z = hv.z + nz * (hv.d / 2 + 0.02) - nx * off
            ;(rand() < 0.25 ? out.lit : out.dark).push(mat4([x, k * 3.4 + 1.1, z], rot))
          }
        }
      }
      if (hv.dome) {
        out.drum.push(mat4([hv.x, hv.h + 0.4, hv.z], 0, [2.6, 0.5, 2.6]))
        out.dome.push(mat4([hv.x, hv.h + 0.6, hv.z], 0, [1.3, 1.9, 1.3]))
      }
      if (hv.tank) out.tank.push(mat4([hv.x + 1.8, hv.h + 0.95, hv.z - 1.8]))
    }
    return out
  }, [])

  return (
    <group>
      <Instances geometry={own.box} material={own.body} matrices={data.body} colors={data.bodyC} onClick={walkToClicked} />
      <Instances geometry={own.box} material={m.carved} matrices={data.crown} />
      <Instances geometry={own.window} material={m.windowGlow} matrices={data.lit} shadows={false} receive={false} />
      <Instances geometry={own.window} material={own.dark} matrices={data.dark} shadows={false} receive={false} />
      <Instances geometry={own.box} material={m.carved} matrices={data.drum} />
      <Instances geometry={own.dome} material={m.marble} matrices={data.dome} />
      <Instances geometry={own.tankGeo} material={own.tank} matrices={data.tank} />
    </group>
  )
}
