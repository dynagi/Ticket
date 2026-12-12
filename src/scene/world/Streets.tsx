import { useMemo } from 'react'
import * as THREE from 'three'
import { STREET_HALF, STREETS, streetFrame, type StreetId } from '../../data/categories'
import { RING_LANE } from '../../navigation/graph'
import { useMats } from '../materials'
import { mat4, useDisposeOnUnmount } from '../utils'
import { Instances, walkToClicked } from './Instances'
import { CHOWK, LANE_HALF, WALL } from './layout'

const FLAT = -Math.PI / 2

/** Paving inside the walls, the countryside outside, kerbs along every street and rings around the chowk. */
export default function Streets() {
  const m = useMats()

  const own = useMemo(() => {
    const floor = m.floor.clone()
    const repeat = (t: THREE.Texture | null) => {
      if (!t) return null
      const c = t.clone()
      c.repeat.set(46, 46)
      c.needsUpdate = true
      return c
    }
    floor.map = repeat(m.floor.map)
    floor.normalMap = repeat(m.floor.normalMap)
    return {
      floor,
      outside: new THREE.MeshStandardMaterial({ color: '#b98256', roughness: 1 }),
      kerbGeo: new THREE.BoxGeometry(1, 0.14, 0.35),
      drainGeo: new THREE.BoxGeometry(1, 0.02, 0.5),
    }
  }, [m])
  useDisposeOnUnmount({ a: own.floor, b: own.outside, c: own.kerbGeo, d: own.drainGeo, e: own.floor.map, f: own.floor.normalMap })

  const data = useMemo(() => {
    const kerbs: THREE.Matrix4[] = []
    const drains: THREE.Matrix4[] = []
    // Kerb lines run along both edges of each main street, outward from the chowk.
    for (const street of Object.keys(STREETS) as StreetId[]) {
      const { dir, perp } = streetFrame(street)
      const len = STREETS[street].length - CHOWK
      const mid = CHOWK + len / 2
      const rotY = Math.atan2(-dir[1], dir[0])
      for (const s of [1, -1]) {
        const lat = s * (STREET_HALF - 0.2)
        kerbs.push(mat4([dir[0] * mid + perp[0] * lat, 0.07, dir[1] * mid + perp[1] * lat], rotY, [len, 1, 1]))
      }
      drains.push(mat4([dir[0] * mid, 0.011, dir[1] * mid], rotY, [len, 1, 1]))
    }
    // Ring lanes get a central drain too.
    for (const s of [1, -1]) {
      drains.push(mat4([s * RING_LANE, 0.011, 0], Math.PI / 2, [RING_LANE * 2, 1, LANE_HALF / 2.5]))
      drains.push(mat4([0, 0.011, s * RING_LANE], 0, [RING_LANE * 2, 1, LANE_HALF / 2.5]))
    }
    return { kerbs, drains }
  }, [])

  return (
    <group>
      <mesh rotation-x={FLAT} position={[0, -0.04, 0]} material={own.outside} receiveShadow onClick={walkToClicked}>
        <circleGeometry args={[480, 48]} />
      </mesh>
      <mesh rotation-x={FLAT} material={own.floor} receiveShadow onClick={walkToClicked}>
        <planeGeometry args={[WALL * 2, WALL * 2]} />
      </mesh>

      {/* Chowk: an octagonal path around the fountain and an outer ring */}
      <mesh rotation-x={FLAT} position={[0, 0.012, 0]} material={m.path} receiveShadow>
        <ringGeometry args={[3.3, 4.6, 8, 1, Math.PI / 8]} />
      </mesh>
      <mesh rotation-x={FLAT} position={[0, 0.012, 0]} material={m.path} receiveShadow>
        <ringGeometry args={[CHOWK - 0.6, CHOWK, 64]} />
      </mesh>

      <Instances geometry={own.kerbGeo} material={m.carved} matrices={data.kerbs} shadows={false} receive />
      <Instances geometry={own.drainGeo} material={m.path} matrices={data.drains} shadows={false} receive />
    </group>
  )
}
