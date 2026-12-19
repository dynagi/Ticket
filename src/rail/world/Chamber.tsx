// The Star Chamber: the booking hall under the dome, where the real terminus sells its tickets.
// Minton tiles underfoot, a teak dado, granite columns, stained glass, and over it all a vault
// painted deep blue and set with gilt stars, held up on cream ribs.

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import Merged from '../../scene/Merged'
import type { AirMats } from '../../air/world/mats'
import { B, C, span, type Vec3 } from '../../air/world/parts'
import { gothicArch, type RailMats } from './mats'
import { CHAMBER, CONCOURSE, FACADE } from './station'

/** A pointed arch drawn as a rib: a tube through the outline of a Gothic arch. */
function pointedRib(spanWidth: number, rise: number, radius = 0.16) {
  const r = spanWidth * 0.8
  const spring = rise - Math.sqrt(r * r - (r - spanWidth / 2) ** 2)
  const pts: THREE.Vector3[] = [new THREE.Vector3(-spanWidth / 2, 0, 0), new THREE.Vector3(-spanWidth / 2, spring, 0)]
  const top = Math.acos((spanWidth / 2 - r) / r)
  for (let i = 1; i <= 10; i++) {
    const a = Math.PI - ((Math.PI - top) * i) / 10
    pts.push(new THREE.Vector3(-spanWidth / 2 + r + Math.cos(a) * r, spring + Math.sin(a) * r, 0))
  }
  // Down the right arc, from the point to the springing.
  for (let i = 1; i <= 10; i++) {
    const b = (Math.PI - top) * (1 - i / 10)
    pts.push(new THREE.Vector3(spanWidth / 2 - r + Math.cos(b) * r, spring + Math.sin(b) * r, 0))
  }
  pts.push(new THREE.Vector3(spanWidth / 2, 0, 0))
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), 48, radius, 6, false)
}

const archGeos = new Map<string, THREE.BufferGeometry>()
const arch = (w: number, h: number) => {
  const key = `${w}:${h}`
  if (!archGeos.has(key)) archGeos.set(key, gothicArch(w, h))
  return archGeos.get(key)!
}

function StainedWindow({ p, r, w, h, rm }: { p: Vec3; r: number; w: number; h: number; rm: RailMats }) {
  return (
    <group position={p} rotation-y={r}>
      <mesh geometry={arch(w + 0.4, h + 0.3)} position={[0, -0.15, 0]} material={rm.limestone} />
      <mesh geometry={arch(w, h)} position={[0, 0, 0.02]} material={rm.stained} />
    </group>
  )
}

/** A granite column with a carved capital and a moulded base. */
function Column({ p, h, rm, mats }: { p: Vec3; h: number; rm: RailMats; mats: AirMats }) {
  return (
    <group position={p}>
      <B p={[0, 0.3, 0]} s={[1.3, 0.6, 1.3]} m={rm.limestone} />
      <C p={[0, 0.75, 0]} r={0.6} h={0.3} m={rm.limestone} sides={16} />
      <C p={[0, h / 2 + 0.6, 0]} r={0.42} h={h - 1.2} m={rm.granite} sides={16} />
      <C p={[0, h - 0.35, 0]} r={0.75} r2={0.45} h={0.7} m={rm.limestone} sides={16} />
      <B p={[0, h + 0.1, 0]} s={[1.6, 0.25, 1.6]} m={rm.limestone} />
      <C p={[0, h - 0.8, 0]} r={0.48} h={0.12} m={mats.brass} sides={16} />
    </group>
  )
}

export default function Chamber({ rm, mats }: { rm: RailMats; mats: AirMats }) {
  const length = CHAMBER.front - CHAMBER.back
  const mid = (CHAMBER.front + CHAMBER.back) / 2
  const rise = 0.55
  const vault = useMemo(
    () => new THREE.CylinderGeometry(CHAMBER.half, CHAMBER.half, length, 40, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, rise, 1),
    [length],
  )
  const transverse = useMemo(() => new THREE.TorusGeometry(CHAMBER.half - 0.05, 0.2, 6, 40, Math.PI).scale(1, rise, 1), [])
  const ridge = useMemo(() => new THREE.CylinderGeometry(0.16, 0.16, length, 6).rotateX(Math.PI / 2), [length])
  const arcade = useMemo(() => pointedRib(12, 4.3, 0.22), [])
  useEffect(() => () => [vault, transverse, ridge, arcade].forEach((g) => g.dispose()), [vault, transverse, ridge, arcade])
  const columns = [14, 2]

  return (
    <group>
      <Merged>
        {/* Minton tiles, and a teak dado and plaster all round. */}
        <mesh position={[0, 0.005, mid]} rotation-x={-Math.PI / 2} material={rm.tiles} receiveShadow>
          <planeGeometry args={[CHAMBER.half * 2, length]} />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s}>
            <B p={[s * (CHAMBER.half - 0.04), 0.65, mid]} s={[0.1, 1.3, length]} m={rm.teak} />
            <B p={[s * (CHAMBER.half - 0.02), 5.9, mid]} s={[0.06, 9.2, length]} m={rm.plaster} />
            <B p={[s * (CHAMBER.half - 0.12), CHAMBER.spring - 0.15, mid]} s={[0.3, 0.3, length]} m={rm.limestone} />
            <B p={[s * (CHAMBER.half - 0.08), 1.35, mid]} s={[0.16, 0.1, length]} m={mats.brass} />
          </group>
        ))}
        {/* The back wall onto the concourse, broken by an arch, and its inner face. */}
        {[-1, 1].map((s) => (
          <group key={`b${s}`}>
            <B p={[s * (CHAMBER.half + CONCOURSE.door) / 2, 10, CHAMBER.back - 0.3]} s={[CHAMBER.half - CONCOURSE.door + 1.4, 20, 0.6]} m={rm.sandstone} />
            <B p={[s * (CHAMBER.half + CONCOURSE.door) / 2, 5.4, CHAMBER.back + 0.02]} s={[CHAMBER.half - CONCOURSE.door, 9.6, 0.04]} m={rm.plaster} />
            <B p={[s * (CHAMBER.half + CONCOURSE.door) / 2, 0.65, CHAMBER.back + 0.06]} s={[CHAMBER.half - CONCOURSE.door, 1.3, 0.1]} m={rm.teak} />
          </group>
        ))}
        <B p={[0, 13.5, CHAMBER.back - 0.3]} s={[CONCOURSE.door * 2, 13, 0.6]} m={rm.sandstone} />
        <mesh geometry={arch(CONCOURSE.door * 2 + 1, 8.2)} position={[0, 0, CHAMBER.back + 0.03]} material={rm.limestone} />
        <mesh geometry={arch(CONCOURSE.door * 2 + 1, 8.2)} position={[0, 0, CHAMBER.back - 0.63]} rotation-y={Math.PI} material={rm.limestone} />
        {/* Inside face of the front wall. */}
        {[-1, 1].map((s) => (
          <B key={`f${s}`} p={[s * (CHAMBER.half + FACADE.door) / 2, 5.4, CHAMBER.front - 0.02]} s={[CHAMBER.half - FACADE.door, 9.6, 0.04]} m={rm.plaster} />
        ))}
        <mesh geometry={arch(FACADE.door * 2 + 1, 8.6)} position={[0, 0, CHAMBER.front - 0.05]} rotation-y={Math.PI} material={rm.limestone} />

        {/* The vault's ribs, and the walls' gilt cornice where it springs. */}
        <mesh geometry={ridge} position={[0, CHAMBER.spring + CHAMBER.half * rise - 0.1, mid]} material={rm.rib} />
        {span(6, CHAMBER.back + 0.4, CHAMBER.front - 0.4).map((z) => (
          <mesh key={z} geometry={transverse} position={[0, CHAMBER.spring, z]} material={rm.rib} />
        ))}
        {[-1, 1].map((s) => <B key={s} p={[s * (CHAMBER.half - 0.3), CHAMBER.spring + 0.1, mid]} s={[0.5, 0.2, length]} m={mats.brass} />)}

        {/* Granite columns down the hall, carrying pointed arches between them. */}
        {[-1, 1].map((s) => (
          <group key={`c${s}`}>
            {columns.map((z) => <Column key={z} p={[s * 6.2, 0, z]} h={9.6} rm={rm} mats={mats} />)}
            <mesh geometry={arcade} position={[s * 6.2, 9.75, 8]} rotation-y={Math.PI / 2} material={rm.rib} />
          </group>
        ))}
      </Merged>

      {/* The vault itself: deep blue, with gilt stars. */}
      <mesh geometry={vault} position={[0, CHAMBER.spring, mid]} material={rm.vault} />

      {/* Stained glass in the walls and over both doors. */}
      <Merged>
        {[16.2, -1.6].map((z) => <StainedWindow key={`w${z}`} p={[-CHAMBER.half + 0.06, 5.9, z]} r={Math.PI / 2} w={2} h={3.8} rm={rm} />)}
        {[16.2, 13, 4, 0.8, -1.6].map((z) => <StainedWindow key={`e${z}`} p={[CHAMBER.half - 0.06, 5.9, z]} r={-Math.PI / 2} w={2} h={3.8} rm={rm} />)}
        <StainedWindow p={[0, 9.4, CHAMBER.back + 0.05]} r={0} w={5.2} h={3.6} rm={rm} />
        <mesh position={[0, 11.6, CHAMBER.front - 0.06]} rotation-y={Math.PI} material={rm.stained}><circleGeometry args={[2.1, 28]} /></mesh>
        <mesh position={[0, 11.6, CHAMBER.front - 0.04]} rotation-y={Math.PI} material={rm.limestone}><ringGeometry args={[2.1, 2.5, 28]} /></mesh>
      </Merged>

      {/* Lanterns down the middle of the hall. */}
      <Merged>
        {[14.5, 8.5].map((z) => (
          <group key={z} position={[0, 0, z]}>
            <C p={[0, 13.6, 0]} r={0.03} h={4} m={mats.brass} />
            <C p={[0, 11.2, 0]} r={0.55} r2={0.3} h={1} m={mats.brass} sides={8} />
            <C p={[0, 10.5, 0]} r={0.42} h={0.8} m={mats.glow} sides={8} />
            <mesh position={[0, 10.5, 0]} rotation-x={Math.PI / 2} material={mats.brass}><torusGeometry args={[1.2, 0.05, 6, 24]} /></mesh>
            {span(6, 0, Math.PI * 2 * (5 / 6)).map((a) => <C key={a} p={[Math.sin(a) * 1.2, 10.65, Math.cos(a) * 1.2]} r={0.09} h={0.3} m={mats.glow} />)}
          </group>
        ))}
      </Merged>
    </group>
  )
}
