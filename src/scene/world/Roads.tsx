import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ZEBRAS } from '../../city/buildings'
import { AVENUES, carriageX, CIRCLE, CITY, CROSS, LANE_HALF, LANES, LINE, PLAZA, ROAD_END, ROAD_HALF } from '../../city/plan'
import { useMats } from '../materials'
import { mat4, useDisposeOnUnmount } from '../utils'
import { Instances, walkToClicked } from './Instances'

const FLAT = -Math.PI / 2
/** Markings stop this far from the middle of a junction. */
const CLEAR = 11

/** A flat strip along one side of AURA Avenue, between two distances from its own centre line. */
function strip(side: number, inner: number, outer: number, from: number, to: number, y: number) {
  const n = Math.ceil(Math.abs(to - from) / 1.5)
  const position: number[] = []
  const index: number[] = []
  for (let i = 0; i <= n; i++) {
    const z = from + ((to - from) * i) / n
    position.push(side * (carriageX(z) + inner), y, z, side * (carriageX(z) + outer), y, z)
    if (i < n) {
      const p = i * 2
      if (side > 0) index.push(p, p + 2, p + 1, p + 1, p + 2, p + 3)
      else index.push(p, p + 1, p + 2, p + 1, p + 3, p + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g.toNonIndexed()
}
function flatRing(a: number, b: number, y: number) {
  const g = new THREE.RingGeometry(a, b, 72).rotateX(FLAT).translate(0, y, CIRCLE.z)
  g.deleteAttribute('uv')
  return g.toNonIndexed()
}

/** Asphalt, kerbs, glowing lane lines, zebra crossings, the promenade and the plaza. */
export default function Roads() {
  const m = useMats()
  const { city } = m

  const data = useMemo(() => {
    const roads: THREE.Matrix4[] = []
    const kerbs: THREE.Matrix4[] = []
    const edges: THREE.Matrix4[] = []
    const dashes: THREE.Matrix4[] = []
    const bars: THREE.Matrix4[] = []
    const gutters: THREE.Matrix4[] = []

    /** The stretches of a road between its junctions. */
    const stretches = (from: number, to: number, junctions: number[], gap: number) => {
      const out: [number, number][] = []
      let a = from
      for (const j of junctions) {
        out.push([a, j - gap])
        a = j + gap
      }
      out.push([a, to])
      return out.filter(([p, q]) => q - p > 1)
    }
    /** A box `wide` across the road and as long as the stretch. */
    const along = (northSouth: boolean, at: number, [a, b]: [number, number], y: number, wide: number, high: number) =>
      northSouth ? mat4([at, y, (a + b) / 2], 0, [wide, high, b - a]) : mat4([(a + b) / 2, y, at], 0, [b - a, high, wide])

    const mark = (northSouth: boolean, at: number, junctions: number[]) => {
      for (const s of stretches(-ROAD_END, ROAD_END, junctions, ROAD_HALF + 3.6)) for (const k of [1, -1]) kerbs.push(along(northSouth, at + k * ROAD_HALF, s, 0.07, 0.22, 0.14))
      for (const s of stretches(-ROAD_END, ROAD_END, junctions, CLEAR)) {
        edges.push(along(northSouth, at, s, 0.03, 0.12, 0.03))
        for (const k of [1, -1]) for (let v = s[0] + 1; v < s[1] - 2; v += 5) dashes.push(along(northSouth, at + k * 3.1, [v, v + 2], 0.03, 0.1, 0.03))
      }
    }
    const avenueJunctions = [CROSS[0], CROSS[1], 0, CROSS[2], CROSS[3]]
    for (const x of AVENUES) {
      if (x !== 0) {
        roads.push(mat4([x, 0.008, 0], 0, [ROAD_HALF * 2, 0.016, ROAD_END * 2]))
        mark(true, x, avenueJunctions)
      } else {
        // AURA Avenue away from the plaza; its bend is drawn separately.
        for (const s of [...stretches(-152, CROSS[1] - 9.6, [CROSS[0]], 9.6), ...stretches(CROSS[2] + 9.6, ROAD_END, [CROSS[3]], 9.6)]) for (const k of [1, -1]) kerbs.push(along(true, k * ROAD_HALF, s, 0.07, 0.22, 0.14))
      }
      // Stop lines.
      for (const z of CROSS)
        for (const s of [1, -1])
          bars.push(
            mat4([x + (s * ROAD_HALF) / 2, 0.028, z - s * 10.4], 0, [ROAD_HALF - 0.5, 0.02, 0.35]),
            mat4([x + s * 10.4, 0.028, z + (s * ROAD_HALF) / 2], 0, [0.35, 0.02, ROAD_HALF - 0.5]),
          )
    }
    for (const z of CROSS) {
      roads.push(mat4([0, 0.006, z], 0, [ROAD_END * 2, 0.012, ROAD_HALF * 2]))
      mark(false, z, AVENUES)
    }
    for (const c of ZEBRAS) {
      const n = Math.round(c.length / 1.15)
      for (let k = 0; k < n; k++) {
        const off = -c.length / 2 + ((k + 0.5) * c.length) / n
        bars.push(c.alongX ? mat4([c.x + off, 0.026, c.z], 0, [0.6, 0.02, c.depth]) : mat4([c.x, 0.026, c.z + off], 0, [c.depth, 0.02, 0.6]))
      }
    }
    // Side lanes and the promenade are edged with a thread of warm light.
    for (const l of LANES) for (const s of [1, -1]) gutters.push(along(true, l.x + s * (LANE_HALF - 0.35), [l.from, l.to], 0.03, 0.08, 0.03))
    for (const s of stretches(-176, 168, [-160, -84, -PLAZA.bow, PLAZA.bow, 84, 160], 7)) if (Math.abs(s[0] + s[1]) > 1) for (const k of [1, -1]) gutters.push(along(false, k * 7.1, s, 0.03, 0.1, 0.03))
    return { roads, kerbs, edges, dashes, bars, gutters }
  }, [])

  const own = useMemo(() => {
    const north = CIRCLE.z + CIRCLE.r - 1
    const sides = [1, -1]
    return {
      box: new THREE.BoxGeometry(1, 1, 1),
      avenue: mergeGeometries([...sides.map((s) => strip(s, -2.85, 2.85, north, ROAD_END, 0.01)), flatRing(CIRCLE.r, CIRCLE.r + 6, 0.012)]),
      line: mergeGeometries([
        ...sides.flatMap((s) => [
          ...[[5, 53], [-53, -5]].flatMap(([a, b]) => [strip(s, 2.8, 2.95, a, b, 0.034), strip(s, -2.95, -2.8, a, b, 0.034), strip(s, -0.06, 0.06, a, b, 0.03)]),
          ...[[75, 117], [-117, -75]].map(([a, b]) => strip(s, -0.06, 0.06, a, b, 0.03)),
        ]),
        flatRing(CIRCLE.r + 2.95, CIRCLE.r + 3.05, 0.03),
        flatRing(CIRCLE.r - 0.2, CIRCLE.r, 0.03),
      ]),
    }
  }, [])
  useDisposeOnUnmount(own)

  return (
    <group>
      <mesh rotation-x={FLAT} position-y={-0.04} material={city.outskirts} onClick={walkToClicked}>
        <circleGeometry args={[760, 64]} />
      </mesh>
      <mesh rotation-x={FLAT} position={[(CITY.maxX + CITY.minX) / 2, 0, (CITY.maxZ + CITY.minZ) / 2]} material={city.paving} receiveShadow onClick={walkToClicked}>
        <planeGeometry args={[CITY.maxX - CITY.minX, CITY.maxZ - CITY.minZ + 12]} />
      </mesh>
      {/* The promenade, and the plaza in the old sandstone paving */}
      <mesh rotation-x={FLAT} position-y={0.004} material={city.promenade} receiveShadow onClick={walkToClicked}>
        <planeGeometry args={[352, LINE * 2]} />
      </mesh>
      <mesh rotation-x={FLAT} position-y={0.02} scale={[PLAZA.rx, PLAZA.rz, 1]} material={m.floor} receiveShadow onClick={walkToClicked}>
        <circleGeometry args={[1, 72]} />
      </mesh>
      <mesh rotation-x={FLAT} position-y={0.035} scale={[PLAZA.rx, PLAZA.rz, 1]} material={city.laneEdge}>
        <ringGeometry args={[0.985, 1, 96]} />
      </mesh>
      <mesh rotation-x={FLAT} position-y={0.035} material={city.laneDash}>
        <ringGeometry args={[8.9, 9, 96]} />
      </mesh>
      <mesh rotation-x={FLAT} position-y={0.035} material={city.laneEdge}>
        <ringGeometry args={[4.3, 4.42, 96]} />
      </mesh>
      <mesh rotation-x={FLAT} position={[0, 0.02, CIRCLE.z]} material={city.garden} receiveShadow>
        <circleGeometry args={[CIRCLE.r - 0.3, 48]} />
      </mesh>

      <Instances geometry={own.box} material={city.asphalt} matrices={data.roads} shadows={false} receive onClick={walkToClicked} />
      <mesh geometry={own.avenue} material={city.asphalt} receiveShadow onClick={walkToClicked} />
      <mesh geometry={own.line} material={city.laneEdge} />
      <Instances geometry={own.box} material={city.kerb} matrices={data.kerbs} shadows={false} receive />
      <Instances geometry={own.box} material={city.laneEdge} matrices={data.edges} shadows={false} />
      <Instances geometry={own.box} material={city.laneDash} matrices={data.dashes} shadows={false} />
      <Instances geometry={own.box} material={city.laneDash} matrices={data.gutters} shadows={false} />
      <Instances geometry={own.box} material={city.zebra} matrices={data.bars} shadows={false} receive />
    </group>
  )
}
