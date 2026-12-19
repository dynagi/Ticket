// The front of the station, after Frederick William Stevens' Victoria Terminus of 1888: a central
// block under a ribbed dome with the figure of Progress on top, a clock in the great gable, corner
// turrets with spires, two wings reaching forward round a forecourt, and the gate piers with the
// lion and the tiger. Buff sandstone banded with blue-grey basalt and trimmed in white limestone,
// pointed Gothic windows lit warm from inside at dusk.
//
// Nearly all of it is drawn through Merged, so the whole front is a handful of draw calls.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import Merged from '../../scene/Merged'
import type { AirMats } from '../../air/world/mats'
import { B, C, span, Words, type Vec3 } from '../../air/world/parts'
import { gothicArch, type RailMats } from './mats'
import { CHAMBER, FACADE, FORECOURT } from './station'

const geoCache = new Map<string, THREE.BufferGeometry>()
const arch = (w: number, h: number) => {
  const key = `${w}:${h}`
  if (!geoCache.has(key)) geoCache.set(key, gothicArch(w, h))
  return geoCache.get(key)!
}

/** A pointed window in a wall that faces `r` (0 faces +z), with a stone surround. */
function Window({ p, w, h, r = 0, m, frame }: { p: Vec3; w: number; h: number; r?: number; m: THREE.Material; frame: THREE.Material }) {
  return (
    <group position={p} rotation-y={r}>
      <mesh geometry={arch(w + 0.36, h + 0.3)} position={[0, -0.15, 0.01]} material={frame} />
      <mesh geometry={arch(w, h)} position={[0, 0, 0.03]} material={m} />
    </group>
  )
}

/** A gable end: a triangle of wall with a limestone coping, standing on y = 0. */
function gableGeo(w: number, h: number, depth: number) {
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(0, h)
  s.lineTo(w / 2, 0)
  s.lineTo(-w / 2, 0)
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2)
}

/** A pitched roof running along x, `w` long, `d` deep, `h` high. */
function roofGeo(w: number, d: number, h: number) {
  const s = new THREE.Shape()
  s.moveTo(-d / 2, 0)
  s.lineTo(0, h)
  s.lineTo(d / 2, 0)
  s.lineTo(-d / 2, 0)
  return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2)
}

/**
 * Bands of basalt and a limestone cornice round a block: the stripes the whole building wears.
 * Only round the outside faces, as strips, so a block with a hall inside it stays hollow.
 */
function Bands({ x, z, w, d, at, rm }: { x: number; z: number; w: number; d: number; at: number[]; rm: RailMats }) {
  const t = 0.24
  return (
    <>
      {at.map((y, i) => {
        const h = i === at.length - 1 ? 0.55 : 0.32
        const m = i === at.length - 1 ? rm.limestone : rm.basalt
        return (
          <group key={y}>
            {[-1, 1].map((s) => (
              <group key={s}>
                <B p={[x, y, z + s * (d / 2 + t / 2 - 0.1)]} s={[w + t * 2, h, t]} m={m} />
                <B p={[x + s * (w / 2 + t / 2 - 0.1), y, z]} s={[t, h, d + t * 2]} m={m} />
              </group>
            ))}
          </group>
        )
      })}
    </>
  )
}

/** An octagonal turret with a spire and a finial. */
function Turret({ p, r, h, spire, rm }: { p: Vec3; r: number; h: number; spire: number; rm: RailMats }) {
  return (
    <group position={p}>
      <C p={[0, h / 2, 0]} r={r} h={h} m={rm.sandstone} sides={8} />
      {span(3, h * 0.3, h * 0.9).map((y) => <C key={y} p={[0, y, 0]} r={r + 0.08} h={0.28} m={rm.basalt} sides={8} />)}
      <C p={[0, h + 0.2, 0]} r={r + 0.22} h={0.4} m={rm.limestone} sides={8} />
      <mesh position={[0, h + 0.4 + spire / 2, 0]} material={rm.dome} castShadow>
        <coneGeometry args={[r * 0.95, spire, 8]} />
      </mesh>
      <C p={[0, h + 0.4 + spire + 0.5, 0]} r={0.06} h={1} m={rm.limestone} />
    </group>
  )
}

/** A clock face, painted: cream with black numerals' marks. */
function useClockFace() {
  const tex = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const c = canvas.getContext('2d')!
    c.fillStyle = '#f6edd6'
    c.beginPath(); c.arc(128, 128, 126, 0, Math.PI * 2); c.fill()
    c.strokeStyle = '#2a1d12'
    c.lineWidth = 10
    c.stroke()
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      c.lineWidth = k % 3 ? 5 : 11
      c.beginPath()
      c.moveTo(128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92)
      c.lineTo(128 + Math.sin(a) * 114, 128 - Math.cos(a) * 114)
      c.stroke()
    }
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#fff2cf', emissiveIntensity: 0.7, roughness: 0.5 }), [tex])
  useEffect(() => () => { tex.dispose(); mat.dispose() }, [tex, mat])
  return mat
}

/** A clock that tells the real time, as the one in the gable does. */
function Clock({ p, r, rm }: { p: Vec3; r: number; rm: RailMats }) {
  const face = useClockFace()
  const hands = useRef<THREE.Group>(null)
  useFrame(() => {
    const g = hands.current
    if (!g) return
    const now = new Date()
    const minutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60
    g.children[0].rotation.z = -(minutes / 720) * Math.PI * 2
    g.children[1].rotation.z = -((minutes % 60) / 60) * Math.PI * 2
  })
  return (
    <group position={p}>
      <mesh material={rm.limestone} position-z={-0.05}><circleGeometry args={[r * 1.18, 32]} /></mesh>
      <mesh material={face}><circleGeometry args={[r, 32]} /></mesh>
      <group ref={hands} position-z={0.05}>
        <mesh material={rm.teak} geometry={handGeo(r * 0.55, r * 0.09)} />
        <mesh material={rm.teak} geometry={handGeo(r * 0.82, r * 0.06)} />
      </group>
    </group>
  )
}

const hands = new Map<string, THREE.BufferGeometry>()
function handGeo(len: number, w: number) {
  const key = `${len}:${w}`
  if (!hands.has(key)) hands.set(key, new THREE.BoxGeometry(w, len, 0.04).translate(0, len / 2 - w, 0))
  return hands.get(key)!
}

/** The figure of Progress on the dome: a robed woman raising a torch in her right hand. */
function Progress({ p, rm, glow }: { p: Vec3; rm: RailMats; glow: THREE.Material }) {
  return (
    <group position={p}>
      <mesh position={[0, 1.1, 0]} material={rm.dome} castShadow><coneGeometry args={[0.55, 2.2, 10]} /></mesh>
      <mesh position={[0, 2.4, 0]} material={rm.dome}><capsuleGeometry args={[0.28, 0.6, 4, 10]} /></mesh>
      <mesh position={[0, 3.05, 0]} material={rm.dome}><sphereGeometry args={[0.22, 12, 10]} /></mesh>
      <mesh position={[0.32, 3.1, 0]} rotation-z={-0.35} material={rm.dome}><capsuleGeometry args={[0.08, 1.1, 4, 8]} /></mesh>
      <mesh position={[0.5, 3.85, 0]} material={rm.limestone}><cylinderGeometry args={[0.1, 0.05, 0.4, 8]} /></mesh>
      <mesh position={[0.5, 4.15, 0]} material={glow}><sphereGeometry args={[0.18, 10, 8]} /></mesh>
      <mesh position={[-0.3, 2.3, 0.1]} rotation-z={0.5} material={rm.dome}><capsuleGeometry args={[0.07, 0.8, 4, 8]} /></mesh>
    </group>
  )
}

/**
 * The great dome over the central block: an octagonal drum with a window in every face, and the
 * dome itself, pointed and ribbed, carrying a lantern and Progress.
 */
function Dome({ p, rm, glow }: { p: Vec3; rm: RailMats; glow: THREE.Material }) {
  const R = 6.2
  const shape = useMemo(() => {
    // The dome's outline from the drum to the lantern, slightly pointed like an onion's shoulder.
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 18; i++) {
      const t = i / 18
      const r = R * Math.cos(t * Math.PI * 0.5) ** 0.8 * (1 + 0.06 * Math.sin(t * Math.PI))
      pts.push(new THREE.Vector2(Math.max(1.05, r), t * 11.5))
    }
    return pts
  }, [])
  const dome = useMemo(() => new THREE.LatheGeometry(shape, 8), [shape])
  const ribs = useMemo(
    () =>
      Array.from({ length: 8 }, (_, k) => {
        const a = (k / 8) * Math.PI * 2
        const curve = new THREE.CatmullRomCurve3(shape.map((v) => new THREE.Vector3(Math.sin(a) * (v.x + 0.05), v.y, Math.cos(a) * (v.x + 0.05))))
        return new THREE.TubeGeometry(curve, 20, 0.16, 5, false)
      }),
    [shape],
  )
  useEffect(() => () => { dome.dispose(); ribs.forEach((g) => g.dispose()) }, [dome, ribs])
  const drum = 7
  return (
    <group position={p}>
      <C p={[0, drum / 2, 0]} r={R + 0.3} h={drum} m={rm.sandstone} sides={8} />
      <C p={[0, 0.5, 0]} r={R + 0.6} h={1} m={rm.limestone} sides={8} />
      <C p={[0, drum - 0.3, 0]} r={R + 0.55} h={0.6} m={rm.limestone} sides={8} />
      <C p={[0, drum * 0.45, 0]} r={R + 0.36} h={0.3} m={rm.basalt} sides={8} />
      {Array.from({ length: 8 }, (_, k) => {
        const a = (k / 8) * Math.PI * 2 + Math.PI / 8
        const d = (R + 0.3) * Math.cos(Math.PI / 8) + 0.02
        return <Window key={k} p={[Math.sin(a) * d, 1.6, Math.cos(a) * d]} r={a} w={1.5} h={3.8} m={rm.lit} frame={rm.limestone} />
      })}
      <mesh geometry={dome} position={[0, drum, 0]} material={rm.dome} castShadow />
      {ribs.map((g, k) => <mesh key={k} geometry={g} position={[0, drum, 0]} material={rm.rib} />)}
      {/* The lantern, open on every side, and the statue over it. */}
      <C p={[0, drum + 11.5 + 1.2, 0]} r={1.25} h={2.4} m={rm.limestone} sides={8} />
      <C p={[0, drum + 11.5 + 1.2, 0]} r={1.3} h={1.2} m={rm.lit} sides={8} />
      <C p={[0, drum + 11.5 + 2.6, 0]} r={1.5} h={0.4} m={rm.rib} sides={8} />
      <Progress p={[0, drum + 11.5 + 2.8, 0]} rm={rm} glow={glow} />
    </group>
  )
}

/** A big cat on a gate pier: the lion for Britain, the tiger for India, as at the real gates. */
function Beast({ p, r, lion, rm }: { p: Vec3; r: number; lion: boolean; rm: RailMats }) {
  return (
    <group position={p} rotation-y={r}>
      <mesh position={[0, 0.5, 0]} rotation-x={Math.PI / 2} material={rm.beast} castShadow><capsuleGeometry args={[0.36, 1.1, 4, 10]} /></mesh>
      {[[-0.22, 0.55], [0.22, 0.55], [-0.22, -0.5], [0.22, -0.5]].map(([x, z]) => (
        <C key={`${x}${z}`} p={[x, 0.18, z]} r={0.1} h={0.4} m={rm.beast} />
      ))}
      <mesh position={[0, 0.95, 0.82]} material={rm.beast}><sphereGeometry args={[lion ? 0.38 : 0.3, 12, 10]} /></mesh>
      {lion && <mesh position={[0, 0.92, 0.7]} material={rm.beast}><sphereGeometry args={[0.52, 12, 10]} /></mesh>}
      <mesh position={[0, 0.88, 1.12]} material={rm.beast}><boxGeometry args={[0.2, 0.16, 0.2]} /></mesh>
      <mesh position={[0, 0.7, -0.95]} rotation-x={-0.9} material={rm.beast}><capsuleGeometry args={[0.05, 0.7, 4, 6]} /></mesh>
      {!lion && [-0.3, 0, 0.3].map((z) => (
        <mesh key={z} position={[0, 0.86, z]} material={rm.basalt}><boxGeometry args={[0.76, 0.05, 0.1]} /></mesh>
      ))}
    </group>
  )
}

/** Everything outside: the forecourt, the road, the front of the building, the dome and the gates. */
export default function Facade({ rm, mats }: { rm: RailMats; mats: AirMats }) {
  const gable = useMemo(() => gableGeo(21, 8.5, 1.4), [])
  const pavilionGable = useMemo(() => gableGeo(12.6, 6.5, 1.2), [])
  const wingRoof = useMemo(() => roofGeo(18.6, 24.7, 5), [])
  const pavilionRoof = useMemo(() => roofGeo(11.2, 12.4, 6.5).rotateY(Math.PI / 2), [])
  useEffect(() => () => [gable, pavilionGable, wingRoof, pavilionRoof].forEach((g) => g.dispose()), [gable, pavilionGable, wingRoof, pavilionRoof])
  const front = FACADE.z + FACADE.thick / 2
  const H = 20
  const back = CHAMBER.back - 0.6
  const depth = front - back
  const mid = (front + back) / 2

  return (
    <group>
      {/* The ground: the paved forecourt, the lawns either side of the walk, and the road beyond. */}
      <Merged>
        <mesh position={[0, -0.01, (front + FORECOURT.front) / 2 + 2]} rotation-x={-Math.PI / 2} material={rm.concourse} receiveShadow>
          <planeGeometry args={[FORECOURT.wide * 2 + 30, FORECOURT.front - front + 8]} />
        </mesh>
        <mesh position={[0, -0.02, FORECOURT.front + 12]} rotation-x={-Math.PI / 2} material={rm.road}>
          <planeGeometry args={[400, 20]} />
        </mesh>
        <mesh position={[0, -0.03, 0]} rotation-x={-Math.PI / 2} material={rm.road}>
          <planeGeometry args={[900, 900]} />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s}>
            <B p={[s * 12.5, 0.08, 25.5]} s={[11, 0.16, 7.5]} m={rm.lawn} />
            <B p={[s * 12.5, 0.18, 25.5]} s={[11.2, 0.2, 0.2]} m={rm.limestone} />
            {/* Iron railings along the road, from the gates out to the corners. */}
            <B p={[s * 26, 0.4, FORECOURT.front - 1.5]} s={[31, 0.8, 0.4]} m={rm.sandstone} />
            {span(26, s * 11, s * 41).map((x) => <C key={x} p={[x, 1.3, FORECOURT.front - 1.5]} r={0.035} h={1.4} m={rm.iron} sides={6} />)}
            <B p={[s * 26, 1.95, FORECOURT.front - 1.5]} s={[31, 0.08, 0.08]} m={rm.iron} />
            {/* The gate piers. */}
            <B p={[s * 9.5, 2.2, 48]} s={[2, 4.4, 2]} m={rm.sandstone} />
            <B p={[s * 9.5, 1.2, 48]} s={[2.15, 0.3, 2.15]} m={rm.basalt} />
            <B p={[s * 9.5, 4.55, 48]} s={[2.4, 0.3, 2.4]} m={rm.limestone} />
          </group>
        ))}
      </Merged>
      <Beast p={[-9.5, 4.7, 48]} r={0} lion rm={rm} />
      <Beast p={[9.5, 4.7, 48]} r={0} lion={false} rm={rm} />

      <Merged>
        {/* The central block: the front wall, broken by the great door, and the sides behind it. */}
        {[-1, 1].map((s) => (
          <group key={s}>
            <B p={[s * (FACADE.half + FACADE.door) / 2, H / 2, FACADE.z]} s={[FACADE.half - FACADE.door, H, FACADE.thick]} m={rm.sandstone} />
            <B p={[s * (CHAMBER.half + 0.7), H / 2, mid]} s={[1.4, H, depth]} m={rm.sandstone} />
          </group>
        ))}
        <B p={[0, (H + 7.5) / 2, FACADE.z]} s={[FACADE.door * 2, H - 7.5, FACADE.thick]} m={rm.sandstone} />
        <B p={[0, H + 0.1, mid]} s={[FACADE.half * 2, 0.4, depth]} m={rm.basalt} />
        <Bands x={0} z={mid} w={FACADE.half * 2} d={depth} at={[0.9, 6.9, 13.2, H - 0.2]} rm={rm} />
        {/* The great door: a pointed portal in limestone, with glass in its head. */}
        <mesh geometry={arch(FACADE.door * 2 + 1.4, 8.6)} position={[0, 0, front + 0.02]} material={rm.limestone} />
        <mesh geometry={arch(FACADE.door * 2, 7.5)} position={[0, 0, front + 0.05]} material={rm.unlit} />
        <mesh position={[0, 6.4, front + 0.07]} material={rm.stained}><circleGeometry args={[1.5, 24]} /></mesh>
        {/* Rows of pointed windows, lit and dark, three storeys of them. */}
        {[-1, 1].map((s) => (
          <group key={`w${s}`}>
            {[5.6, 9.2, 12.6].map((x) => <Window key={x} p={[s * x, 1.8, front]} w={1.6} h={4} m={x === 9.2 ? rm.unlit : rm.lit} frame={rm.limestone} />)}
            {[2, 5.6, 9.2, 12.6].map((x) => <Window key={x} p={[s * x, 8, front]} w={1.4} h={3.8} m={(x * 10) % 3 > 1 ? rm.unlit : rm.lit} frame={rm.limestone} />)}
            {[5.6, 9.2, 12.6].map((x) => <Window key={x} p={[s * x, 14.3, front]} w={1.2} h={3.4} m={rm.lit} frame={rm.limestone} />)}
          </group>
        ))}
        {/* The great gable over the door, with the clock in it. */}
        <mesh geometry={gable} position={[0, H, FACADE.z]} material={rm.sandstone} castShadow />
        <mesh geometry={gableGeo(22.4, 9.2, 0.6)} position={[0, H - 0.1, FACADE.z + 0.6]} material={rm.limestone} />
        <mesh geometry={gableGeo(19.6, 7.6, 0.8)} position={[0, H + 0.1, FACADE.z + 0.7]} material={rm.sandstone} />

        {/* The wings, set back, and the pavilions they end in, reaching forward round the forecourt. */}
        {[-1, 1].map((s) => (
          <group key={`wing${s}`}>
            <B p={[s * 23, 7.5, mid]} s={[18, 15, depth]} m={rm.sandstone} />
            <Bands x={s * 23} z={mid} w={18} d={depth} at={[0.9, 6.9, 14.8]} rm={rm} />
            <mesh geometry={wingRoof} position={[s * 23, 15, mid]} material={rm.roofTile} castShadow />
            {span(4, s * 16.5, s * 29.5).map((x) => (
              <group key={x}>
                <Window p={[x, 1.8, front]} w={1.5} h={3.8} m={rm.lit} frame={rm.limestone} />
                <Window p={[x, 8.2, front]} w={1.3} h={3.6} m={Math.abs(x) % 2 > 1 ? rm.lit : rm.unlit} frame={rm.limestone} />
              </group>
            ))}
            <B p={[s * 26, 8.5, (front + FORECOURT.wingFront) / 2]} s={[12, 17, FORECOURT.wingFront - front]} m={rm.sandstone} />
            <Bands x={s * 26} z={(front + FORECOURT.wingFront) / 2} w={12} d={FORECOURT.wingFront - front} at={[0.9, 6.9, 12.8, 16.8]} rm={rm} />
            <mesh geometry={pavilionRoof} position={[s * 26, 17, (front + FORECOURT.wingFront) / 2]} material={rm.roofTile} castShadow />
            <mesh geometry={pavilionGable} position={[s * 26, 17, FORECOURT.wingFront - 0.6]} material={rm.sandstone} />
            <mesh position={[s * 26, 19.6, FORECOURT.wingFront + 0.02]} material={rm.stained}><circleGeometry args={[1.3, 20]} /></mesh>
            {/* The pavilion's end, facing the road, and its side, facing the walk. */}
            {[-2.6, 0, 2.6].map((dx) => (
              <group key={dx}>
                <Window p={[s * 26 + dx, 1.8, FORECOURT.wingFront]} w={1.4} h={3.8} m={rm.lit} frame={rm.limestone} />
                <Window p={[s * 26 + dx, 8.2, FORECOURT.wingFront]} w={1.3} h={3.6} m={dx ? rm.lit : rm.unlit} frame={rm.limestone} />
                <Window p={[s * 26 + dx, 13.6, FORECOURT.wingFront]} w={1.1} h={2.8} m={rm.lit} frame={rm.limestone} />
              </group>
            ))}
            {span(3, front + 2.5, FORECOURT.wingFront - 2.5).map((z) => (
              <group key={z}>
                <Window p={[s * 20, 1.8, z]} r={-s * Math.PI / 2} w={1.4} h={3.8} m={rm.lit} frame={rm.limestone} />
                <Window p={[s * 20, 8.2, z]} r={-s * Math.PI / 2} w={1.3} h={3.6} m={rm.unlit} frame={rm.limestone} />
              </group>
            ))}
          </group>
        ))}
      </Merged>

      {/* Turrets at the corners of the central block and of each pavilion. */}
      <Merged>
        {[-1, 1].map((s) => (
          <group key={s}>
            <Turret p={[s * FACADE.half, 0, front - 0.3]} r={1.5} h={25} spire={7} rm={rm} />
            <Turret p={[s * 20.2, 0, FORECOURT.wingFront - 0.2]} r={1} h={20} spire={4.5} rm={rm} />
            <Turret p={[s * 31.8, 0, FORECOURT.wingFront - 0.2]} r={1} h={20} spire={4.5} rm={rm} />
            <Turret p={[s * FACADE.half, 0, CHAMBER.back]} r={1.2} h={22} spire={5} rm={rm} />
          </group>
        ))}
      </Merged>

      <Clock p={[0, H + 3.4, FACADE.z + 1.12]} r={2.05} rm={rm} />
      {/* Raised on a podium behind the gable, so it stands clear over it as the real one does. */}
      <C p={[0, H + 1.6, (front + CHAMBER.back) / 2 - 2]} r={9.2} h={3.2} m={rm.sandstone} sides={8} />
      <group position={[0, H + 3.2, (front + CHAMBER.back) / 2 - 2]} scale={1.3}>
        <Dome p={[0, 0, 0]} rm={rm} glow={mats.glow} />
      </group>
      <Words text="CHHATRAPATI SHIVAJI MAHARAJ TERMINUS" p={[0, 18.7, front + 0.35]} height={0.5} color="#3a2a1a" />
      <Words text="छत्रपति शिवाजी महाराज टर्मिनस" p={[0, 17.85, front + 0.35]} height={0.5} color="#3a2a1a" font="700 128px 'Noto Sans Devanagari', 'Nirmala UI', Mangal, sans-serif" />
    </group>
  )
}
