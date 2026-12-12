import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Category } from '../../data/categories'
import { dayLive } from '../../store/useDayNight'
import { useFrame } from '../cityFrame'
import { makeBus, makeCoach } from '../life/vehicles'
import { useMats } from '../materials'
import Merged from '../Merged'
import { Finial } from '../parts'
import { canvasTexture } from '../signage'
import { archGeo, mat4, onionGeo, useDisposeOnUnmount } from '../utils'
import { Instances } from '../world/Instances'
import { B, C, Letters, roofGeo, SIDES, Site, span } from './kit'

const TRACKS = [-9.2, -16.6]

function clockFace() {
  return canvasTexture(256, 256, (ctx, w) => {
    const c = w / 2
    ctx.fillStyle = '#fff4d8'
    ctx.beginPath()
    ctx.arc(c, c, c, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#3a1d10'
    ctx.lineWidth = 12
    ctx.stroke()
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      ctx.lineWidth = k % 3 ? 6 : 12
      ctx.beginPath()
      ctx.moveTo(c + Math.sin(a) * c * 0.72, c - Math.cos(a) * c * 0.72)
      ctx.lineTo(c + Math.sin(a) * c * 0.88, c - Math.cos(a) * c * 0.88)
      ctx.stroke()
    }
  })
}

/** The station: a sandstone front with two clock towers, and a glass train shed behind it. */
export function RailStation({ category }: { category: Category }) {
  const m = useMats()
  const { city } = m
  const hands = useRef<(THREE.Group | null)[]>([])
  const arriving = useRef<THREE.Group>(null)
  const own = useMemo(() => {
    const face = clockFace()
    return {
      face,
      clock: new THREE.MeshBasicMaterial({ map: face }),
      hand: new THREE.BoxGeometry(1, 1, 0.06).translate(0, 0.42, 0),
      disc: new THREE.CircleGeometry(1.5, 32),
      vault: new THREE.CylinderGeometry(8.4, 8.4, 39, 28, 1, true, Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.82, 1),
      glass: new THREE.MeshStandardMaterial({ color: '#9fd0e8', roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.42, side: THREE.DoubleSide, emissive: '#ffd9a0', emissiveIntensity: 0.12 }),
      rib: new THREE.TorusGeometry(8.45, 0.16, 6, 28, Math.PI).rotateY(Math.PI / 2).scale(1, 0.82, 1),
      engine: makeCoach('#e0662f', true).rotateY(Math.PI / 2),
      coach: makeCoach('#0f6d63').rotateY(Math.PI / 2),
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.2 }),
    }
  }, [])
  useDisposeOnUnmount(own)

  useFrame(({ clock }) => {
    own.clock.color.setScalar(0.85 + dayLive.glow * 0.5)
    own.glass.emissiveIntensity = dayLive.glow * 0.3
    const now = new Date()
    const minutes = now.getHours() * 60 + now.getMinutes()
    hands.current.forEach((h) => {
      if (!h) return
      h.children[0].rotation.z = -(minutes / 720) * Math.PI * 2
      h.children[1].rotation.z = -((minutes % 60) / 60) * Math.PI * 2
    })
    // The near train pulls in, waits, and pulls out again.
    if (arriving.current) {
      const t = (clock.elapsedTime % 36) / 36
      const k = t < 0.2 ? 1 - (1 - t / 0.2) ** 2 : t < 0.7 ? 1 : t < 0.95 ? 1 - ((t - 0.7) / 0.25) ** 2 : 0
      arriving.current.position.x = -9.6 + k * 18.8
    }
  })

  return (
    <Site category={category}>
      <Merged>
        {SIDES.map((s) => (
          <group key={s}>
            <B p={[s * 13, 4.6, -0.6]} s={[13.2, 9.2, 10]} m={m.sandstoneWide} />
            <B p={[s * 13, 9.3, -0.6]} s={[13.6, 0.4, 10.4]} m={m.carved} />
            <B p={[s * 13, 9.6, 4.2]} s={[13.4, 0.12, 0.12]} m={city.neonCyan} />
            <B p={[s * 13, 4.9, 4.5]} s={[13.3, 0.3, 0.4]} m={m.carved} />
            {span(3, 8.2, 13.8).map((x) => (
              <group key={x}>
                <mesh geometry={archGeo(1.9, 3.8)} position={[s * x, 0.4, 4.43]} material={city.window} />
                <mesh geometry={archGeo(1.3, 2.7)} position={[s * x, 5.6, 4.43]} material={city.window} />
                <mesh position={[s * x, 3.25, 4.44]} material={m.gold}>
                  <torusGeometry args={[1.02, 0.09, 6, 20, Math.PI]} />
                </mesh>
              </group>
            ))}
            {/* Clock tower */}
            <B p={[s * 17.4, 9, 2.4]} s={[4.4, 18, 4.4]} m={m.sandstoneWide} />
            <mesh geometry={archGeo(1.8, 5)} position={[s * 17.4, 5.4, 4.63]} material={city.window} />
            {[12.4, 17.9].map((y) => (
              <B key={y} p={[s * 17.4, y, 2.4]} s={[4.9, 0.4, 4.9]} m={m.carved} />
            ))}
            <mesh geometry={onionGeo(2, 3.4)} position={[s * 17.4, 18.1, 2.4]} material={m.marble} />
            <Finial position={[s * 17.4, 21.4, 2.4]} scale={1.4} />
            <C p={[s * 17.4, 17.6, 2.4]} r={2.35} h={0.2} m={city.neonSaffron} />
          </group>
        ))}
        {/* The shed: platforms, tracks, ribs and end walls */}
        <B p={[0, 2.3, -5.4]} s={[39, 4.6, 0.4]} m={m.sandstoneWide} />
        <B p={[0, 2.3, -20.1]} s={[39, 4.6, 0.4]} m={m.sandstoneWide} />
        <B p={[0, 0.08, -12.9]} s={[39, 0.1, 14.6]} m={city.black} />
        <B p={[0, 0.5, -12.9]} s={[39, 1, 3.9]} m={city.promenade} />
        {SIDES.map((s) => (
          <group key={s}>
            <B p={[0, 1.03, -12.9 + s * 1.8]} s={[39, 0.05, 0.16]} m={city.laneDash} />
            <B p={[s * 19.4, 2.3, -12.9]} s={[0.4, 4.6, 14.6]} m={m.sandstoneWide} />
          </group>
        ))}
        {span(7, -19.4, 19.4).map((x) => (
          <mesh key={x} geometry={own.rib} position={[x, 4.6, -12.9]} material={city.steel} />
        ))}
        {span(4, -13, 13).map((x) => (
          <group key={x}>
            <C p={[x, 1, -12.9]} r={0.12} h={3.4} m={city.steel} slim />
            <B p={[x, 4.35, -12.9]} s={[3.2, 0.1, 1.2]} m={city.white} />
            <B p={[x, 4.27, -12.9]} s={[2.8, 0.06, 0.18]} m={city.lamp} />
          </group>
        ))}
        {SIDES.map((s) => (
          <Windows key={s} x={s * 9.6} z={TRACKS[1]} m={city.window} />
        ))}
        <mesh geometry={own.coach} position={[-9.6, 0.1, TRACKS[1]]} material={own.paint} />
        <mesh geometry={own.engine} position={[9.6, 0.1, TRACKS[1]]} material={own.paint} />
      </Merged>
      <mesh geometry={own.vault} position={[0, 4.6, -12.9]} material={own.glass} renderOrder={1} />
      <group ref={arriving}>
        <mesh geometry={own.engine} position={[0, 0.1, TRACKS[0]]} material={own.paint} castShadow />
        <Windows x={0} z={TRACKS[0]} m={city.window} />
      </group>
      {SIDES.map((s, i) => (
        <group key={s} position={[s * 17.4, 15.1, 4.68]}>
          <mesh geometry={own.disc} material={own.clock} />
          <group
            position-z={0.05}
            ref={(g) => {
              hands.current[i] = g
            }}
          >
            <mesh geometry={own.hand} scale={[0.16, 0.8, 1]} material={m.iron} />
            <mesh geometry={own.hand} scale={[0.1, 1.2, 1]} material={m.iron} />
          </group>
        </group>
      ))}
      <Letters text="AURA JUNCTION" color="#8ff5e6" width={15} p={[0, 13.4, -4.6]} />
    </Site>
  )
}

/** Lit windows down both sides of a coach. */
const Windows = ({ x, z, m }: { x: number; z: number; m: THREE.Material }) => (
  <>
    {span(6, -6.6, 4.8).map((v) => (
      <B key={v} p={[x + v, 2.86, z]} s={[1.7, 0.72, 3]} m={m} />
    ))}
  </>
)

const BAYS = [10.6, 14.6, 18.6, 22.6, 26.2]
const BUS_COLORS = ['#e07a2e', '#1f6fb5', '#c9302c', '#1d8a55', '#f2b632']

/** The bus terminal: two sweeping canopies with coaches waiting in their bays. */
export function BusTerminal({ category }: { category: Category }) {
  const { city } = useMats()
  const own = useMemo(() => {
    const bus = makeBus()
    return {
      body: bus.body,
      lamps: bus.lamps,
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.2 }),
      lamp: new THREE.MeshBasicMaterial({ vertexColors: true }),
      roof: roofGeo(21.6, 0.3, (t) => [6.4 - t * 16, 5.3 + Math.sin(t * Math.PI) * 1.5 + t * 0.6]),
    }
  }, [])
  useDisposeOnUnmount(own)
  useFrame(() => own.lamp.color.setScalar(0.6 + dayLive.glow * 1.8))
  const { at, colors } = useMemo(() => {
    const at = SIDES.flatMap((s) => BAYS.map((x) => mat4([s * x, 0.05, -2.6], s * 0.14)))
    return { at, colors: at.map((_, i) => BUS_COLORS[(i * 3) % BUS_COLORS.length]) }
  }, [])
  return (
    <Site category={category}>
      <Merged>
        <B p={[0, 0.05, -2]} s={[56, 0.08, 14]} m={city.black} />
        {/* Ticket hall */}
        <B p={[0, 5, -14.4]} s={[55.5, 10, 10.6]} m={city.hall} />
        <B p={[0, 10.3, -14.4]} s={[56, 0.6, 11.4]} m={city.white} />
        <B p={[0, 0.5, -14.4]} s={[56, 1, 11]} m={city.concrete} />
        {span(15, -27.4, 27.4).map((x) => (
          <B key={x} p={[x, 5, -9]} s={[0.2, 10, 0.3]} m={city.white} />
        ))}
        {SIDES.map((s) => (
          <group key={s}>
            <mesh geometry={own.roof} position={[s * 17.4, 0, 0]} material={city.white} />
            <B p={[s * 17.4, 5.25, 6.4]} s={[21.6, 0.12, 0.12]} m={city.shopNeon.buses} />
            <B p={[s * 17.4, 5.2, -2]} s={[20.6, 0.06, 0.4]} m={city.lamp} />
            {[8.4, 16.6, 24.5].map((x) => (
              <C key={x} p={[s * x, 0, 4.8]} r={0.16} h={5.6} m={city.steel} slim />
            ))}
            {[8.6, 12.6, 16.6, 20.6, 24.5].map((x) => (
              <B key={x} p={[s * x, 0.14, -2.4]} s={[0.12, 0.06, 10]} m={city.laneDash} />
            ))}
          </group>
        ))}
        {/* Time-table tower */}
        <B p={[26, 9, -8]} s={[3.4, 18, 1.4]} m={city.white} />
        <B p={[26, 18.2, -8]} s={[3.8, 0.4, 1.8]} m={city.shopNeon.buses} />
      </Merged>
      <Letters text="AURA BUS TERMINAL" color="#ffb07a" width={26} p={[0, 13, -8.6]} />
      <Letters text="BUS" color="#ffb07a" width={3} p={[26, 14.6, -7.2]} />
      <Instances geometry={own.body} material={own.paint} matrices={at} colors={colors} />
      <Instances geometry={own.lamps} material={own.lamp} matrices={at} shadows={false} />
    </Site>
  )
}
