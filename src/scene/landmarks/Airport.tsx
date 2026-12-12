import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Category } from '../../data/categories'
import { dayLive } from '../../store/useDayNight'
import { useFrame } from '../cityFrame'
import { makeAirliner } from '../life/vehicles'
import { useMats } from '../materials'
import Merged from '../Merged'
import { mat4, useDisposeOnUnmount } from '../utils'
import { Instances } from '../world/Instances'
import { B, C, Letters, roofGeo, SIDES, Site, span } from './kit'

/** The runway runs north to south, this far behind the terminal. */
const RUNWAY = -110
const HALF = 116
const STANDS = [-35, 0, 35]

/** Sky Bazaar's airport: a glass terminal under a wave roof, control tower, three jets at the gates and one always leaving. */
export default function Airport({ category }: { category: Category }) {
  const { city, marble } = useMats()
  const own = useMemo(
    () => ({
      roof: roofGeo(39, 0.55, (t) => [7 - t * 43, 11.4 + Math.sin(t * Math.PI * 1.7 + 0.5) * 2.1 + t * 1.6]),
      red: makeAirliner('#d9423c'),
      blue: makeAirliner('#1f6fb5'),
      gold: makeAirliner('#e8a21c'),
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.3 }),
      box: new THREE.BoxGeometry(1, 1, 1),
      ground: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    }),
    [],
  )
  useDisposeOnUnmount(own)
  const lights = useMemo(() => {
    const edge = []
    const centre = []
    for (let x = -HALF; x <= HALF; x += 8) for (const s of SIDES) edge.push(mat4([x, 0.2, RUNWAY + s * 8], 0, [0.5, 0.3, 0.5]))
    for (let x = -HALF + 6; x <= HALF; x += 12) centre.push(mat4([x, 0.07, RUNWAY], 0, [6, 0.03, 0.5]))
    // Painted lines that lead each jet to its stand.
    const lead = STANDS.map((x) => mat4([x, 0.07, -70], 0, [0.3, 0.03, 66]))
    return { edge, centre, lead }
  }, [])

  return (
    <Site category={category}>
      <Merged>
        <mesh geometry={own.ground} position={[0, 0.03, -93]} scale={[HALF * 2, 1, 118]} material={city.paving} />
        <mesh geometry={own.ground} position={[0, 0.05, RUNWAY]} scale={[HALF * 2, 1, 18]} material={city.black} />
        {SIDES.map((s) => (
          <group key={s}>
            {/* Departure halls, glass from floor to roof */}
            <B p={[s * 26.3, 5.4, -15]} s={[38.4, 10.8, 34]} m={city.hall} />
            <B p={[s * 26.3, 0.4, -15]} s={[38.9, 0.8, 34.5]} m={city.concrete} />
            <B p={[s * 26.3, 5.2, 2.2]} s={[38.6, 0.35, 0.5]} m={city.white} />
            {span(10, 7.6, 45).map((x) => (
              <B key={x} p={[s * x, 5.4, 2.2]} s={[0.22, 10.8, 0.4]} m={city.white} />
            ))}
            <mesh geometry={own.roof} position={[s * 26.5, 0, 0]} material={city.white} />
            <B p={[s * 26.5, 11.6, 7]} s={[39, 0.14, 0.14]} m={city.neonCyan} />
            {span(4, 11, 42).map((x) => (
              <C key={x} p={[s * x, 0, 5.6]} r={0.22} h={12} m={city.white} slim />
            ))}
            {/* Walkways to the gates */}
            <B p={[s * 35 - 4.6, 4.4, -40]} s={[2.6, 2.6, 19]} m={city.white} />
            <B p={[s * 35 - 4.6, 4.6, -40]} s={[2.7, 1, 18]} m={city.hall} />
            <C p={[s * 35 - 4.6, 0, -47]} r={0.5} h={3.2} m={city.steel} slim />
          </group>
        ))}
        <B p={[0, 6, -20]} s={[14.4, 12, 27]} m={city.hall} />
        <B p={[0, 12.3, -20]} s={[15, 0.6, 28]} m={city.white} />
        <B p={[-4.6, 4.4, -41]} s={[2.6, 2.6, 17]} m={city.white} />
        {/* Control tower */}
        <C p={[38, 0, -24]} r={1.9} h={38} m={marble} />
        <C p={[38, 34, -24]} r={3} h={2.6} m={city.white} />
        <C p={[38, 37.4, -24]} r={4.4} h={3.4} m={city.hall} />
        <C p={[38, 36.8, -24]} r={4.7} h={0.5} m={city.neonCyan} />
        <C p={[38, 40.8, -24]} r={4.9} h={0.7} m={city.white} />
        <C p={[38, 41.5, -24]} r={0.12} h={6} m={city.steel} slim />
        <C p={[38, 47.4, -24]} r={0.4} h={0.8} m={city.aviation} slim />
      </Merged>
      <Letters text="AURA AIRPORT" color="#8fd0ff" width={24} p={[-26.5, 15.6, 6]} />
      <Letters text="DEPARTURES" color="#ffc978" width={20} p={[26.5, 15.4, 6]} />
      {[own.red, own.blue, own.gold].map((g, i) => (
        <mesh key={i} geometry={g} material={own.paint} position={[STANDS[i], 0, -61]} castShadow />
      ))}
      <Instances geometry={own.box} material={city.lamp} matrices={lights.edge} shadows={false} />
      <Instances geometry={own.box} material={city.zebra} matrices={lights.centre} shadows={false} />
      <Instances geometry={own.box} material={city.laneDash} matrices={lights.lead} shadows={false} />
      <Departing plane={own.blue} paint={own.paint} />
    </Site>
  )
}

/** One jet after another lines up, runs down the runway and climbs away over the city's edge. */
const CYCLE = 34
function Departing({ plane, paint }: { plane: THREE.BufferGeometry; paint: THREE.Material }) {
  const ref = useRef<THREE.Group>(null)
  const lamp = useMemo(() => new THREE.MeshBasicMaterial({ color: '#fff' }), [])
  useDisposeOnUnmount({ lamp })
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const t = clock.elapsedTime % CYCLE
    const roll = Math.max(0, t - 3)
    // Speeds up along the ground (local -x is north), then climbs.
    const run = roll < 9 ? 1.25 * roll * roll : 101.25 + 22.5 * (roll - 9) * 1.5
    const air = Math.max(0, run - 150)
    g.position.set(104 - run, Math.min(air * 0.24, air * air * 0.0016), RUNWAY)
    g.rotation.set(0, -Math.PI / 2, 0)
    g.rotateX(-Math.min(0.24, air * 0.004))
    g.visible = run < 760
    lamp.color.setScalar(0.6 + dayLive.glow * (Math.sin(clock.elapsedTime * 9) > 0.6 ? 7 : 1.4))
  })
  return (
    <group ref={ref}>
      <mesh geometry={plane} material={paint} castShadow />
      {[[15.4, 4.3, -4], [-15.4, 4.3, -4], [0, 1.6, 9]].map((p) => (
        <mesh key={p[0]} position={p as [number, number, number]} material={lamp}>
          <sphereGeometry args={[0.4, 8, 6]} />
        </mesh>
      ))}
    </group>
  )
}
