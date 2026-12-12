import { useMemo } from 'react'
import * as THREE from 'three'
import { STREET_HALF, STREETS, streetFrame, type StreetId } from '../../data/categories'
import { RING_LANE } from '../../navigation/graph'
import { useMats } from '../materials'
import { mat4, useDisposeOnUnmount } from '../utils'
import { Instances, walkToClicked } from './Instances'
import { CHOWK, LANE_HALF, WALL } from './layout'

const FLAT = -Math.PI / 2
/** The roads carry on into the new city outside the gates. */
const BEYOND = 250

/** Pale paving, dark asphalt streets with glowing lane markings, and the sandstone plaza. */
export default function Streets() {
  const m = useMats()
  const { city } = m
  const own = useMemo(() => ({ box: new THREE.BoxGeometry(1, 1, 1) }), [])
  useDisposeOnUnmount(own)

  const data = useMemo(() => {
    const roads: THREE.Matrix4[] = []
    const edges: THREE.Matrix4[] = []
    const dashes: THREE.Matrix4[] = []
    for (const street of Object.keys(STREETS) as StreetId[]) {
      const { dir, perp } = streetFrame(street)
      // Royal Street ends at the palace; the others run out through their gates.
      const end = street === 'north' ? STREETS.north.length + 4 : BEYOND
      const len = end - CHOWK + 1
      const mid = CHOWK - 1 + len / 2
      const rotY = Math.atan2(-dir[1], dir[0])
      roads.push(mat4([dir[0] * mid, 0.008, dir[1] * mid], rotY, [len, 0.016, STREET_HALF * 2 - 0.5]))
      for (const s of [1, -1]) {
        // Broken where the side lane crosses, so the lines read as lanes.
        const spans = [[CHOWK + 0.4, RING_LANE - LANE_HALF], [RING_LANE + LANE_HALF, end]]
        for (const [a, b] of spans) {
          const c = (a + b) / 2
          const lat = s * (STREET_HALF - 0.72)
          edges.push(mat4([dir[0] * c + perp[0] * lat, 0.03, dir[1] * c + perp[1] * lat], rotY, [b - a, 0.03, 0.1]))
        }
      }
      for (let a = CHOWK + 2; a < end - 3; a += 4) {
        if (Math.abs(a + 1 - RING_LANE) < LANE_HALF + 1) continue
        dashes.push(mat4([dir[0] * (a + 1), 0.03, dir[1] * (a + 1)], rotY, [1.8, 0.03, 0.14]))
      }
    }
    for (const s of [1, -1]) {
      roads.push(mat4([s * RING_LANE, 0.006, 0], Math.PI / 2, [RING_LANE * 2 + LANE_HALF * 2, 0.012, LANE_HALF * 2 - 0.3]))
      roads.push(mat4([0, 0.006, s * RING_LANE], 0, [RING_LANE * 2 + LANE_HALF * 2, 0.012, LANE_HALF * 2 - 0.3]))
      for (let a = -RING_LANE + 4; a <= RING_LANE - 4; a += 5) {
        if (Math.abs(a) < STREET_HALF + 1) continue
        dashes.push(mat4([s * RING_LANE, 0.03, a], Math.PI / 2, [1.2, 0.03, 0.1]), mat4([a, 0.03, s * RING_LANE], 0, [1.2, 0.03, 0.1]))
      }
    }
    return { roads, edges, dashes }
  }, [])

  return (
    <group>
      <mesh rotation-x={FLAT} position-y={-0.04} material={city.outskirts} onClick={walkToClicked}>
        <circleGeometry args={[520, 64]} />
      </mesh>
      <mesh rotation-x={FLAT} material={city.paving} receiveShadow onClick={walkToClicked}>
        <planeGeometry args={[WALL * 2, WALL * 2]} />
      </mesh>
      <Instances geometry={own.box} material={city.asphalt} matrices={data.roads} shadows={false} receive onClick={walkToClicked} />
      <Instances geometry={own.box} material={city.laneEdge} matrices={data.edges} shadows={false} />
      <Instances geometry={own.box} material={city.laneDash} matrices={data.dashes} shadows={false} />

      {/* Plaza: the old sandstone paving, ringed with light */}
      <mesh rotation-x={FLAT} position-y={0.02} material={m.floor} receiveShadow onClick={walkToClicked}>
        <circleGeometry args={[CHOWK, 64]} />
      </mesh>
      <mesh rotation-x={FLAT} position-y={0.035} material={city.laneEdge}>
        <ringGeometry args={[CHOWK - 0.25, CHOWK, 96]} />
      </mesh>
      <mesh rotation-x={FLAT} position-y={0.035} material={city.laneDash}>
        <ringGeometry args={[8.9, 9, 96]} />
      </mesh>
      <mesh rotation-x={FLAT} position-y={0.035} material={city.laneEdge}>
        <ringGeometry args={[4.3, 4.42, 96]} />
      </mesh>
    </group>
  )
}
