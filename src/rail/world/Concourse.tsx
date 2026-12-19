// The concourse across the heads of the platforms: a granite floor, a steel roof with lights in it,
// and the departure board hung high in the middle, where everyone stops and looks up. The board is
// one painted texture, redrawn when the trip changes, with a bar of light pulsing behind your train.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import Merged from '../../scene/Merged'
import type { AirMats } from '../../air/world/mats'
import { B, C, span, Words } from '../../air/world/parts'
import { clock, trainsOn } from '../data/trains'
import { useRail } from '../store'
import type { RailMats } from './mats'
import { CHAMBER, CONCOURSE, placeFor } from './station'

const ROWS = 8
const BOARD = { w: 16, h: 5.4 }

/** Draw the board: a header, and a row per train in amber LED letters. */
function drawBoard(c: CanvasRenderingContext2D, w: number, h: number, rows: { no: string; name: string; to: string; at: string; pf: string; me: boolean }[]) {
  c.fillStyle = '#050608'
  c.fillRect(0, 0, w, h)
  const rowH = h / (ROWS + 1.4)
  const cols = [0.03, 0.15, 0.55, 0.76, 0.9]
  c.font = `700 ${Math.round(rowH * 0.42)}px Sora, system-ui, sans-serif`
  c.fillStyle = '#ffd27a'
  ;['TRAIN', 'NAME', 'TO', 'DEP', 'PF'].forEach((t, i) => c.fillText(t, cols[i] * w, rowH * 0.78))
  c.fillStyle = '#ffd27a'
  c.fillRect(0, rowH * 1.08, w, 3)
  c.font = `600 ${Math.round(rowH * 0.5)}px Sora, system-ui, sans-serif`
  rows.forEach((r, i) => {
    const y = rowH * (1.4 + i) + rowH * 0.7
    c.fillStyle = r.me ? '#3EE6D2' : '#ff9a1f'
    c.fillText(r.no, cols[0] * w, y)
    c.fillText(r.name.toUpperCase().slice(0, 22), cols[1] * w, y)
    c.fillText(r.to, cols[2] * w, y)
    c.fillText(r.at, cols[3] * w, y)
    c.fillText(r.pf, cols[4] * w, y)
  })
}

/** The departure board: the day's trains, with yours in it and lit. */
function Board({ mats }: { mats: AirMats }) {
  const day = useRail((s) => s.day)
  const train = useRail((s) => s.train)
  const d = placeFor('board')!
  const canvas = useMemo(() => {
    const el = document.createElement('canvas')
    el.width = 2048
    el.height = Math.round((2048 * BOARD.h) / BOARD.w)
    return el
  }, [])
  const tex = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }, [canvas])
  const face = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 1.2, roughness: 0.4 }), [tex])
  const bar = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3EE6D2', emissive: '#3EE6D2', emissiveIntensity: 0.5, transparent: true, opacity: 0.22, depthWrite: false }), [])
  useEffect(() => () => [tex, face, bar].forEach((x) => x.dispose()), [tex, face, bar])
  const at = useRef(-1)
  // Show the eight departures around yours, or the next eight from now.
  const rows = useMemo(() => {
    const all = trainsOn(day)
    const now = new Date()
    const minutes = now.getHours() * 60 + now.getMinutes()
    let from = train ? all.findIndex((t) => t.number === train.number) - 3 : all.findIndex((t) => t.departs >= minutes)
    if (from < 0) from = 0
    from = Math.min(from, Math.max(0, all.length - ROWS))
    const shown = all.slice(from, from + ROWS)
    at.current = shown.findIndex((t) => t.number === train?.number)
    return shown.map((t) => ({ no: t.number, name: t.name, to: t.dest.city, at: clock(t.departs), pf: String(t.platform), me: t.number === train?.number }))
  }, [day, train])
  useEffect(() => {
    const c = canvas.getContext('2d')
    if (!c) return
    drawBoard(c, canvas.width, canvas.height, rows)
    tex.needsUpdate = true
  }, [rows, canvas, tex])
  const pulse = useRef<THREE.Mesh>(null)
  useFrame(({ clock: t }) => {
    bar.opacity = 0.16 + (Math.sin(t.elapsedTime * 3.2) * 0.5 + 0.5) * 0.18
    if (pulse.current) pulse.current.visible = at.current >= 0
  })
  const rowH = BOARD.h / (ROWS + 1.4)
  const barY = BOARD.h / 2 - rowH * (1.4 + Math.max(0, at.current)) - rowH / 2
  return (
    <group position={[d.x, 7.4, d.z]} rotation-y={d.facing}>
      <B p={[0, 0, -0.18]} s={[BOARD.w + 0.5, BOARD.h + 0.5, 0.3]} m={mats.dark} />
      <mesh material={face}><planeGeometry args={[BOARD.w, BOARD.h]} /></mesh>
      <mesh ref={pulse} position={[0, barY, 0.02]} material={bar}><planeGeometry args={[BOARD.w, rowH * 0.95]} /></mesh>
      {[-1, 1].map((s) => <C key={s} p={[s * 6, BOARD.h / 2 + 2.2, -0.15]} r={0.04} h={4} m={mats.steel} />)}
      <Words text="DEPARTURES · प्रस्थान" p={[0, BOARD.h / 2 + 0.6, 0]} height={0.6} color="#ffd27a" glow={1.6} />
    </group>
  )
}

/** A big station clock, hung over the way out to the platforms. */
function StationClock({ mats }: { mats: AirMats }) {
  const hands = useRef<THREE.Group>(null)
  useFrame(() => {
    const g = hands.current
    if (!g) return
    const now = new Date()
    const m = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60
    g.children[0].rotation.z = -(m / 720) * Math.PI * 2
    g.children[1].rotation.z = -((m % 60) / 60) * Math.PI * 2
  })
  const face = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fbf6ea', emissive: '#fff4d8', emissiveIntensity: 0.6 }), [])
  useEffect(() => () => face.dispose(), [face])
  return (
    <group position={[0, 10.6, -9]}>
      <C p={[0, 0.9, 0]} r={0.04} h={1.8} m={mats.brass} />
      {[0.08, -0.08].map((z) => (
        <group key={z} position-z={z} rotation-y={z < 0 ? Math.PI : 0}>
          <mesh material={face}><circleGeometry args={[0.9, 32]} /></mesh>
          <mesh position-z={-0.02} material={mats.brass}><circleGeometry args={[1, 32]} /></mesh>
        </group>
      ))}
      <group ref={hands} position-z={0.1}>
        <mesh position={[0, 0.25, 0]} material={mats.dark}><boxGeometry args={[0.07, 0.6, 0.02]} /></mesh>
        <mesh position={[0, 0.36, 0]} material={mats.dark}><boxGeometry args={[0.04, 0.8, 0.02]} /></mesh>
      </group>
    </group>
  )
}

export default function Concourse({ rm, mats }: { rm: RailMats; mats: AirMats }) {
  const W = CONCOURSE.half * 2
  const D = CONCOURSE.front - CONCOURSE.back
  const mid = (CONCOURSE.front + CONCOURSE.back) / 2
  return (
    <group>
      <Merged>
        <mesh position={[0, 0.004, mid]} rotation-x={-Math.PI / 2} material={rm.concourse} receiveShadow>
          <planeGeometry args={[W, D]} />
        </mesh>
        {/* A border of the hall's tiles down the middle, from the arch to the platforms. */}
        <mesh position={[0, 0.008, mid]} rotation-x={-Math.PI / 2} material={rm.tiles}>
          <planeGeometry args={[4, D]} />
        </mesh>
        {/* Side walls, glazed above. */}
        {[-1, 1].map((s) => (
          <group key={s}>
            <B p={[s * CONCOURSE.half, 2.5, mid]} s={[0.5, 5, D]} m={rm.sandstone} />
            <B p={[s * CONCOURSE.half, 5.1, mid]} s={[0.6, 0.3, D]} m={rm.basalt} />
            <mesh position={[s * CONCOURSE.half, 8.7, mid]} rotation-y={Math.PI / 2} material={mats.glass}><planeGeometry args={[D, 7]} /></mesh>
          </group>
        ))}
        {/* The front wall either side of the booking hall: the backs of the wings. */}
        {[-1, 1].map((s) => (
          <B key={`f${s}`} p={[s * (CHAMBER.half + 1 + (CONCOURSE.half - CHAMBER.half - 1) / 2), 7, CONCOURSE.front - 0.6]} s={[CONCOURSE.half - CHAMBER.half - 1, 14, 0.8]} m={rm.sandstone} />
        ))}
        {/* The roof: steel trusses across, roof sheet over them, and a run of lights down each bay. */}
        <B p={[0, CONCOURSE.roof + 0.4, mid]} s={[W, 0.2, D]} m={rm.canopy} />
        {span(5, CONCOURSE.back + 2, CONCOURSE.front - 2).map((z) => (
          <group key={z}>
            <B p={[0, CONCOURSE.roof - 0.2, z]} s={[W, 0.5, 0.3]} m={rm.iron} />
            <B p={[0, CONCOURSE.roof - 1.4, z]} s={[W, 0.16, 0.2]} m={rm.iron} />
            {span(9, -CONCOURSE.half + 3, CONCOURSE.half - 3).map((x) => (
              <B key={x} p={[x, CONCOURSE.roof - 0.8, z]} s={[0.12, 1.2, 0.12]} m={rm.iron} />
            ))}
          </group>
        ))}
        {span(4, -21, 21).map((x) => <B key={x} p={[x, CONCOURSE.roof - 0.05, mid]} s={[0.3, 0.1, D - 3]} m={mats.glow} />)}
        {/* Columns. */}
        {[-22, -11, 11, 22].map((x) => (
          <group key={x} position={[x, 0, -15]}>
            <C p={[0, CONCOURSE.roof / 2, 0]} r={0.3} h={CONCOURSE.roof} m={rm.iron} sides={12} />
            <C p={[0, 0.4, 0]} r={0.5} h={0.8} m={rm.granite} sides={12} />
          </group>
        ))}
        {/* Benches along the walls, and the entry gates to the platforms. */}
        {[-1, 1].map((s) =>
          span(4, CONCOURSE.back + 4, CONCOURSE.front - 4).map((z) => (
            <group key={`${s}${z}`} position={[s * (CONCOURSE.half - 1.2), 0, z]}>
              <B p={[0, 0.45, 0]} s={[0.55, 0.06, 2.6]} m={rm.teak} />
              <B p={[s * 0.25, 0.75, 0]} s={[0.06, 0.6, 2.6]} m={rm.teak} />
              <B p={[0, 0.22, 0]} s={[0.4, 0.44, 0.12]} m={rm.iron} />
            </group>
          )),
        )}
      </Merged>
      <Words text="MUMBAI CSMT" p={[0, 11, CONCOURSE.front - 1.05]} r={Math.PI} height={1} color="#ffd27a" glow={1.4} />
      <Board mats={mats} />
      <StationClock mats={mats} />
    </group>
  )
}
