// A train standing at a platform: a WAP-7 electric at the country end, and behind it the rake of
// LHB coaches in the train's own paint — Rajdhani red, Duronto yellow and green, Vande Bharat white
// with its streamlined driving cars, the mail trains in red and cream. Every coach carries its
// number by the door on the platform side, as the real ones do.

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import Merged from '../../scene/Merged'
import type { AirMats } from '../../air/world/mats'
import { B, Words } from '../../air/world/parts'
import { COACH } from '../data/coach'
import { LIVERIES, type Kind, type Train } from '../data/trains'
import { coachZ, LOCO, locoZ } from './station'

/** The top of the rail, below the platform's edge. */
export const RAIL_Y = -0.9

/** Windows down a coach side, painted once per livery: frames in the body colour, warm glass. */
function windowTextures(body: string) {
  const make = (lit: boolean) => {
    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 64
    const c = canvas.getContext('2d')!
    c.fillStyle = lit ? '#000000' : body
    c.fillRect(0, 0, 128, 64)
    c.fillStyle = lit ? '#ffd8a0' : '#1c2733'
    c.beginPath()
    c.roundRect(14, 6, 100, 52, 8)
    c.fill()
    if (!lit) {
      c.fillStyle = 'rgba(255,255,255,0.18)'
      c.fillRect(20, 10, 30, 44)
    }
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.RepeatWrapping
    t.repeat.set(14, 1)
    return t
  }
  return { map: make(false), glow: make(true) }
}

function useLivery(kind: Kind) {
  const l = LIVERIES[kind]
  const set = useMemo(() => {
    const tex = windowTextures(l.body)
    return {
      tex,
      body: new THREE.MeshStandardMaterial({ color: l.body, roughness: 0.42, metalness: 0.25, envMapIntensity: 1.2 }),
      band: new THREE.MeshStandardMaterial({ color: l.band, roughness: 0.45, metalness: 0.2 }),
      roof: new THREE.MeshStandardMaterial({ color: l.roof, roughness: 0.6, metalness: 0.4 }),
      windows: new THREE.MeshStandardMaterial({ map: tex.map, emissiveMap: tex.glow, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.3 }),
      cab: new THREE.MeshStandardMaterial({ color: '#0d141c', roughness: 0.1, metalness: 0.6 }),
      lamp: new THREE.MeshStandardMaterial({ color: '#fff7e0', emissive: '#fff1c4', emissiveIntensity: 3 }),
      loco: new THREE.MeshStandardMaterial({ color: kind === 'vande' ? l.body : '#9e2b25', roughness: 0.45, metalness: 0.25 }),
      locoBand: new THREE.MeshStandardMaterial({ color: '#efe6d3', roughness: 0.5 }),
    }
  }, [kind, l.body, l.band, l.roof])
  useEffect(
    () => () => {
      Object.values(set).forEach((v) => v instanceof THREE.Material && v.dispose())
      set.tex.map.dispose()
      set.tex.glow.dispose()
    },
    [set],
  )
  return set
}

/** The streamlined driving car's nose, as a profile pushed across the width of the train. */
function noseGeo() {
  const s = new THREE.Shape()
  s.moveTo(0, -0.05)
  s.lineTo(0, 3.15)
  s.bezierCurveTo(1.4, 3.1, 2.9, 2.6, 3.6, 1.4)
  s.bezierCurveTo(3.95, 0.8, 4, 0.3, 3.9, -0.05)
  s.lineTo(0, -0.05)
  return new THREE.ExtrudeGeometry(s, { depth: 3.1, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 10 })
    .translate(0, 0, -1.55)
    .rotateY(-Math.PI / 2)
}

const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.12, 12).rotateZ(Math.PI / 2)

/** One bogie: a frame and its wheelsets, `axles` of them. */
function Bogie({ z, axles, mats, full }: { z: number; axles: number; mats: AirMats; full: boolean }) {
  const pitch = axles === 3 ? 1.9 : 2.56
  const across = (axles - 1) * pitch
  return (
    <group position={[0, 0, z]}>
      <B p={[0, RAIL_Y + 0.62, 0]} s={[2.5, 0.4, across + 0.9]} m={mats.dark} />
      {full &&
        Array.from({ length: axles }, (_, i) => -across / 2 + i * pitch).flatMap((az) =>
          [-0.84, 0.84].map((x) => <mesh key={`${az}${x}`} geometry={wheelGeo} position={[x, RAIL_Y + 0.46, az]} material={mats.steel} />),
        )}
    </group>
  )
}

/** A coach body, the doors at each end, the bellows between it and the next, and its bogies. */
function CoachBody({ z, liv, mats, full }: { z: number; liv: ReturnType<typeof useLivery>; mats: AirMats; full: boolean }) {
  const L = COACH.length - 0.5
  const W = COACH.width
  const base = RAIL_Y + 0.85
  return (
    <group position={[0, 0, z]}>
      <B p={[0, base + 1.5, 0]} s={[W, 3, L]} m={liv.body} />
      <mesh position={[0, base + 1.65, 0]} material={liv.windows}><boxGeometry args={[W + 0.02, 0.76, L - 4.2]} /></mesh>
      <B p={[0, base + 0.98, 0]} s={[W + 0.03, 0.2, L - 0.2]} m={liv.band} />
      <B p={[0, base + 2.2, 0]} s={[W + 0.03, 0.08, L - 0.2]} m={liv.band} />
      <B p={[0, base + 3.12, 0]} s={[W - 0.2, 0.28, L]} m={liv.roof} />
      <B p={[0, base + 3.3, 0]} s={[W - 0.9, 0.12, L - 1]} m={liv.roof} />
      {full && [-1, 1].map((e) => (
        <group key={e}>
          <B p={[0, base + 1.1, e * (L / 2 - 1)]} s={[W + 0.04, 2.05, 0.82]} m={mats.dark} />
          <B p={[0, base + 1.55, e * (L / 2 - 1)]} s={[W + 0.06, 0.4, 0.4]} m={liv.windows} />
          <B p={[0, base + 1.45, e * (L / 2 + 0.25)]} s={[1.9, 2.4, 0.5]} m={mats.rubber} />
        </group>
      ))}
      <B p={[0, base - 0.12, 0]} s={[2.4, 0.4, 12]} m={mats.dark} />
      {[-1, 1].map((e) => <Bogie key={e} z={e * 8} axles={2} mats={mats} full={full} />)}
    </group>
  )
}

/** The WAP-7: a red and cream box with a cab at each end, a pantograph up, six axles under it. */
function Loco({ z, liv, mats, full }: { z: number; liv: ReturnType<typeof useLivery>; mats: AirMats; full: boolean }) {
  const base = RAIL_Y + 0.95
  return (
    <group position={[0, 0, z]}>
      <B p={[0, base + 1.6, 0]} s={[3.1, 3.2, LOCO - 1]} m={liv.loco} />
      <B p={[0, base + 1.05, 0]} s={[3.13, 0.36, LOCO - 1]} m={liv.locoBand} />
      <B p={[0, base + 3.35, 0]} s={[2.7, 0.35, LOCO - 2]} m={liv.roof} />
      {[-1, 1].map((e) => (
        <group key={e}>
          <B p={[0, base + 2.45, e * (LOCO / 2 - 0.45)]} s={[2.6, 0.9, 0.08]} m={liv.cab} />
          <B p={[0, base + 0.75, e * (LOCO / 2 - 0.45)]} s={[0.5, 0.25, 0.1]} m={liv.lamp} />
          <Bogie z={e * 6.4} axles={3} mats={mats} full={full} />
        </group>
      ))}
      {/* The pantograph, up against the wire. */}
      <group position={[0, base + 3.55, -4]}>
        <mesh rotation-x={0.6} position={[0, 0.5, 0.3]} material={mats.steel}><boxGeometry args={[0.08, 1.3, 0.08]} /></mesh>
        <mesh rotation-x={-0.6} position={[0, 0.5, -0.3]} material={mats.steel}><boxGeometry args={[0.08, 1.3, 0.08]} /></mesh>
        <B p={[0, 1.05, 0]} s={[1.8, 0.06, 0.2]} m={mats.steel} />
      </group>
    </group>
  )
}

/**
 * A whole train on its track at x. Coach 0 is behind the locomotive, at the country end; the last
 * coach stands at the buffers. `full` draws the doors, bogie wheels and numbers; a train on a far
 * platform is only its shapes. `mine` is the coach to light up for the visitor.
 */
export default function TrainModel({ train, x, mats, full, mine, side, cap }: {
  train: Train
  x: number
  mats: AirMats
  full: boolean
  mine?: string | null
  /** Which side of the train the platform is on: the numbers are painted there. */
  side: 1 | -1
  /** Draw only this many coaches nearest the buffers, for a train that is only scenery. */
  cap?: number
}) {
  const liv = useLivery(train.kind)
  const nose = useMemo(() => (train.kind === 'vande' ? noseGeo() : null), [train.kind])
  useEffect(() => () => nose?.dispose(), [nose])
  const n = train.rake.length
  // Vande Bharat has a nose at each end instead of a locomotive; it stands a nose back from the buffers.
  const shift = train.kind === 'vande' ? -4 : 0
  const shown = cap ? train.rake.map((c, i) => ({ c, i })).slice(Math.max(0, n - cap)) : train.rake.map((c, i) => ({ c, i }))
  const glow = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3EE6D2', emissive: '#3EE6D2', emissiveIntensity: 2.2 }), [])
  useEffect(() => () => glow.dispose(), [glow])
  return (
    <group position={[x, 0, shift]}>
      <Merged key={`${train.id}-${full}-${cap ?? 0}`}>
        {shown.map(({ c, i }) => <CoachBody key={`${c.id}-${i}`} z={coachZ(n, i)} liv={liv} mats={mats} full={full} />)}
        {train.kind !== 'vande' && (!cap || cap >= n) && <Loco z={locoZ(n)} liv={liv} mats={mats} full={full} />}
        {nose && (
          <>
            <mesh geometry={nose} position={[0, RAIL_Y + 0.85, coachZ(n, n - 1) + COACH.length / 2 - 0.25]} material={liv.body} />
            <mesh geometry={nose} position={[0, RAIL_Y + 0.85, coachZ(n, 0) - COACH.length / 2 + 0.25]} rotation-y={Math.PI} material={liv.body} />
          </>
        )}
      </Merged>
      {nose && (
        <>
          {/* The windscreens on the noses, and a blue sweep down each side. */}
          <mesh position={[0, RAIL_Y + 3.15, coachZ(n, n - 1) + COACH.length / 2 + 1.7]} rotation-x={-0.75} material={liv.cab}><planeGeometry args={[2.4, 1.6]} /></mesh>
          <mesh position={[0, RAIL_Y + 3.15, coachZ(n, 0) - COACH.length / 2 - 1.7]} rotation-x={0.75} rotation-y={Math.PI} material={liv.cab}><planeGeometry args={[2.4, 1.6]} /></mesh>
          <B p={[0, RAIL_Y + 1.6, coachZ(n, n - 1) + COACH.length / 2 + 3.6]} s={[1.6, 0.15, 0.2]} m={liv.lamp} />
        </>
      )}
      {full &&
        shown.map(({ c, i }) => {
          const z = coachZ(n, i)
          const me = c.id === mine
          return (
            <group key={`n${c.id}-${i}`}>
              <Words
                text={c.id}
                p={[side * (COACH.width / 2 + 0.03), RAIL_Y + 3.05, z + COACH.length / 2 - 3.2]}
                r={side * Math.PI / 2}
                height={me ? 0.5 : 0.36}
                color={me ? '#3EE6D2' : '#f4f1ea'}
                glow={me ? 2 : 0.6}
              />
              {me && (
                // The door the visitor will climb in by, outlined in light.
                <group position={[side * (COACH.width / 2 + 0.05), RAIL_Y + 1.95, z + COACH.length / 2 - 1.25]}>
                  <B p={[0, 1.05, 0]} s={[0.04, 0.08, 0.96]} m={glow} />
                  <B p={[0, -1.05, 0]} s={[0.04, 0.08, 0.96]} m={glow} />
                  <B p={[0, 0, 0.46]} s={[0.04, 2.1, 0.06]} m={glow} />
                  <B p={[0, 0, -0.46]} s={[0.04, 2.1, 0.06]} m={glow} />
                </group>
              )}
            </group>
          )
        })}
      {full && train.kind !== 'vande' && (
        <Words text={`WAP-7 · ${30000 + (Number(train.number) % 700)}`} p={[side * 1.58, RAIL_Y + 2.2, locoZ(n)]} r={side * Math.PI / 2} height={0.3} color="#efe6d3" />
      )}
    </group>
  )
}
