// The three places in the Star Chamber where something is chosen: the reservation windows with the
// route map over them, the chai stall in the middle of the hall, and the payment window opposite.
// Touching a thing here is the same as choosing it in the panel: both write the same store.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import Merged from '../../scene/Merged'
import type { AirMats } from '../../air/world/mats'
import { B, C, span, Words, type Vec3 } from '../../air/world/parts'
import { CSMT, DESTINATIONS, onMap, stationBy } from '../data/stations'
import { reachableDestinations } from '../data/trains'
import { reachable, SNACKS, type Step } from '../journey'
import { plan, rail, toggleSnack, useRail } from '../store'
import { gothicArch, type RailMats } from './mats'
import { CHAMBER, placeFor } from './station'
import { walkTo } from './Walker'

/** A rough outline of India, in longitude and latitude, for the map on the wall. */
const INDIA: [number, number][] = [
  [68.2, 23.6], [70, 22], [72.6, 21], [72.9, 19], [73.4, 16.2], [74.6, 13], [75.8, 11.2], [76.4, 9.5], [77.5, 8.1], [78.2, 8.9],
  [79.3, 10.3], [79.9, 12], [80.3, 13.5], [80.1, 15.4], [81.3, 16.4], [82.3, 17], [84.1, 18.3], [85.1, 19.5], [86.9, 20.8],
  [87, 21.6], [88.2, 21.8], [89, 22], [89.1, 22.9], [88.7, 24.3], [88.1, 24.6], [88.3, 25.5], [89.8, 25.4], [89.8, 26.4],
  [92, 26.9], [92.4, 26.2], [92, 24.9], [91.4, 24.1], [92.3, 23.7], [92.7, 22.1], [93.4, 23.9], [94.2, 24.5], [94.6, 25.7],
  [95.3, 26.6], [96.1, 27.4], [97.3, 28.2], [96, 29.4], [94.3, 29.3], [92.5, 27.9], [91.6, 27.8], [89.9, 26.9], [88.1, 27.9],
  [88.1, 26.4], [85.5, 26.7], [84, 27.5], [82, 27.9], [80.1, 28.8], [80.4, 30.2], [78.8, 31.2], [78.7, 32.6], [79.5, 32.6],
  [78.9, 34.3], [77.8, 35.5], [76.2, 35.9], [74.4, 34.8], [74.1, 33.5], [74.9, 32.5], [74.6, 31], [73.6, 29.9], [72.4, 28.3],
  [71, 27.6], [69.5, 26.6], [70.3, 25.6], [69.6, 24.3],
]

const pointer = (on: boolean) => {
  document.body.style.cursor = on ? 'pointer' : ''
}

/** Use a thing at a place: right there if you are at it, or walk there first. */
function useAt(step: Step) {
  return (act: () => void) => {
    const s = rail.get()
    if (s.step === step) act()
    else if (reachable(step, s)) walkTo(step)
  }
}

/** The map, painted: India in gold on navy, with the lines out of Bombay. */
function useMapTexture() {
  const tex = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1024
    const c = canvas.getContext('2d')!
    const g = c.createRadialGradient(512, 512, 100, 512, 512, 760)
    g.addColorStop(0, '#16284f')
    g.addColorStop(1, '#0a142c')
    c.fillStyle = g
    c.fillRect(0, 0, 1024, 1024)
    const at = (lng: number, lat: number): [number, number] => {
      const [u, v] = onMap({ code: '', city: '', name: '', lat, lng })
      return [512 + u * 470, 512 - v * 470]
    }
    c.beginPath()
    INDIA.forEach(([lng, lat], i) => (i ? c.lineTo(...at(lng, lat)) : c.moveTo(...at(lng, lat))))
    c.closePath()
    c.fillStyle = 'rgba(214,182,137,0.16)'
    c.fill()
    c.strokeStyle = '#d6b36a'
    c.lineWidth = 4
    c.stroke()
    // The lines out of Bombay, gently curved, as a railway map draws them.
    const [mx, my] = at(CSMT.lng, CSMT.lat)
    c.strokeStyle = 'rgba(232,198,106,0.55)'
    c.lineWidth = 3
    c.setLineDash([14, 8])
    for (const d of DESTINATIONS) {
      const [x, y] = at(d.lng, d.lat)
      c.beginPath()
      c.moveTo(mx, my)
      c.quadraticCurveTo((mx + x) / 2 + (y - my) * 0.12, (my + y) / 2 - (x - mx) * 0.12, x, y)
      c.stroke()
    }
    c.setLineDash([])
    // A gilt frame.
    c.strokeStyle = '#c8a24a'
    c.lineWidth = 18
    c.strokeRect(9, 9, 1006, 1006)
    c.lineWidth = 3
    c.strokeRect(34, 34, 956, 956)
    c.fillStyle = '#e8c66a'
    c.font = '700 40px Sora, system-ui, sans-serif'
    c.fillText('FROM BOMBAY · CSMT', 60, 92)
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }, [])
  useEffect(() => () => tex.dispose(), [tex])
  return tex
}

/** The route map on the wall over the reservation windows. Each pin chooses where you are going. */
function RouteMap({ p, size, mats }: { p: Vec3; size: number; mats: AirMats }) {
  const tex = useMapTexture()
  const board = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.6 }), [tex])
  const pinOff = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffb547', emissiveIntensity: 1.2 }), [])
  const pinOn = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3EE6D2', emissive: '#3EE6D2', emissiveIntensity: 2.4 }), [])
  const home = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ff5c7a', emissive: '#ff5c7a', emissiveIntensity: 2 }), [])
  useEffect(() => () => [board, pinOff, pinOn, home].forEach((m) => m.dispose()), [board, pinOff, pinOn, home])
  const to = useRail((s) => s.to)
  const over = useRail((s) => s.over)
  const use = useAt('booking')
  const half = size / 2
  const places = useMemo(() => reachableDestinations(), [])
  const pulse = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (pulse.current) pulse.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 4) * 0.25)
  })
  // The chosen line, drawn as a glowing tube from Bombay to the pin.
  const line = useMemo(() => {
    const d = to ? stationBy(to) : null
    if (!d) return null
    const [mu, mv] = onMap(CSMT)
    const [u, v] = onMap(d)
    const a = new THREE.Vector3(mu * half * 0.92, mv * half * 0.92, 0.04)
    const b = new THREE.Vector3(u * half * 0.92, v * half * 0.92, 0.04)
    const mid = a.clone().add(b).multiplyScalar(0.5).add(new THREE.Vector3(-(b.y - a.y) * 0.12, (b.x - a.x) * 0.12, 0.02))
    return new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 32, 0.035, 6, false)
  }, [to, half])
  useEffect(() => () => line?.dispose(), [line])
  const [hu, hv] = onMap(CSMT)
  return (
    <group position={p} rotation-y={Math.PI / 2}>
      <mesh material={board}><planeGeometry args={[size, size]} /></mesh>
      <B p={[0, -half - 0.18, 0.05]} s={[size + 0.3, 0.2, 0.14]} m={mats.brass} />
      <mesh position={[hu * half * 0.92, hv * half * 0.92, 0.05]} material={home}><sphereGeometry args={[0.11, 12, 10]} /></mesh>
      <Words text="BOMBAY" p={[hu * half * 0.92 - 0.55, hv * half * 0.92, 0.05]} height={0.2} color="#ff9eb2" glow={1.2} />
      {line && <mesh geometry={line} material={pinOn} />}
      {places.map((d) => {
        const [u, v] = onMap(d)
        const mine = d.code === to
        const hot = over === `pin:${d.code}`
        return (
          <group key={d.code} position={[u * half * 0.92, v * half * 0.92, 0.06]}>
            <mesh
              ref={mine ? pulse : undefined}
              material={mine ? pinOn : pinOff}
              onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); pointer(true); rail.set({ over: `pin:${d.code}` }) }}
              onPointerOut={() => { pointer(false); if (rail.get().over === `pin:${d.code}`) rail.set({ over: null }) }}
              onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); use(() => plan({ to: d.code })) }}
            >
              <sphereGeometry args={[mine || hot ? 0.15 : 0.11, 12, 10]} />
            </mesh>
            {/* A bigger, invisible target, so a pin is easy to hit from across the hall. */}
            <mesh visible={false} onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); use(() => plan({ to: d.code })) }}>
              <sphereGeometry args={[0.32, 8, 6]} />
            </mesh>
            {(mine || hot || size > 5) && (
              <Words text={d.city.toUpperCase()} p={[0.2 + d.city.length * 0.055, 0, 0]} height={mine || hot ? 0.24 : 0.17} color={mine ? '#3EE6D2' : '#f4e3b5'} glow={mine ? 1.6 : 0.9} />
            )}
          </group>
        )
      })}
    </group>
  )
}

const windowArch = gothicArch(1.1, 1.6)

/**
 * A row of ticket windows in a teak screen, with a marble counter in front: the reservation windows
 * on the west wall, and the same joinery for payment on the east.
 */
function Windows({ step, rm, mats, label, sub }: { step: Step; rm: RailMats; mats: AirMats; label: string; sub: string }) {
  const d = placeFor(step)!
  return (
    <group position={[d.x, 0, d.z]} rotation-y={d.facing}>
      <Merged>
        <B p={[0, 0.52, 0]} s={[d.width, 1.04, d.depth]} m={rm.teak} />
        <B p={[0, 1.07, 0.06]} s={[d.width + 0.1, 0.07, d.depth + 0.16]} m={rm.limestone} />
        <B p={[0, 2.3, -d.depth / 2 + 0.06]} s={[d.width, 2.4, 0.12]} m={rm.teak} />
        <B p={[0, 3.62, -d.depth / 2 + 0.1]} s={[d.width + 0.2, 0.28, 0.24]} m={rm.teak} />
        <B p={[0, 4.1, -d.depth / 2 + 0.08]} s={[d.width, 0.7, 0.1]} m={rm.led} />
        {span(5, -d.width / 2 + 1.3, d.width / 2 - 1.3).map((x) => (
          <group key={x} position={[x, 1.14, -d.depth / 2 + 0.13]}>
            <mesh geometry={windowArch} material={rm.lit} />
            {span(5, -0.4, 0.4).map((gx) => <B key={gx} p={[gx, 0.7, 0.02]} s={[0.025, 1.4, 0.02]} m={mats.brass} />)}
            <B p={[0, 0.06, 0.14]} s={[1.2, 0.08, 0.3]} m={mats.brass} />
          </group>
        ))}
        {/* A carved crest over the middle window. */}
        <B p={[0, 3.25, -d.depth / 2 + 0.16]} s={[1.8, 0.4, 0.08]} m={mats.brass} />
      </Merged>
      <Words text={label} p={[-d.width / 4, 4.12, -d.depth / 2 + 0.15]} height={0.42} color="#ffb547" glow={1.8} />
      <Words text={sub} p={[d.width / 4, 4.12, -d.depth / 2 + 0.15]} height={0.42} color="#ffb547" glow={1.8} font="700 128px 'Noto Sans Devanagari', 'Nirmala UI', Mangal, sans-serif" />
      {span(5, -d.width / 2 + 1.3, d.width / 2 - 1.3).map((x, i) => (
        <Words key={x} text={`${i + 1}`} p={[x, 3.0, -d.depth / 2 + 0.16]} height={0.3} color="#f4e3b5" glow={0.8} />
      ))}
      {/* Clerks at their windows, seen through the glass. */}
      {span(3, -d.width / 2 + 1.3, d.width / 2 - 1.3).map((x) => (
        <group key={`c${x}`} position={[x, 0, -d.depth / 2 - 0.45]}>
          <mesh position={[0, 1.1, 0]} material={mats.cloth}><capsuleGeometry args={[0.22, 0.5, 4, 8]} /></mesh>
          <mesh position={[0, 1.62, 0]} material={mats.skin}><sphereGeometry args={[0.15, 10, 8]} /></mesh>
        </group>
      ))}
    </group>
  )
}

export function BookingWindows({ rm, mats }: { rm: RailMats; mats: AirMats }) {
  return (
    <>
      <Windows step="booking" rm={rm} mats={mats} label="RESERVATION" sub="आरक्षण" />
      <RouteMap p={[-CHAMBER.half + 0.12, 7.2, 8.5]} size={5.2} mats={mats} />
    </>
  )
}

/** A UPI code: a square of pixels that looks like one, drawn from a fixed pattern. */
function useQrTexture() {
  const tex = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 340
    const c = canvas.getContext('2d')!
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, 256, 340)
    c.fillStyle = '#1f2a6b'
    c.fillRect(0, 0, 256, 56)
    c.fillStyle = '#ffffff'
    c.font = '700 30px Sora, system-ui, sans-serif'
    c.fillText('SCAN & PAY', 30, 38)
    let h = 2166136261
    const cell = 8
    c.fillStyle = '#111111'
    for (let y = 0; y < 25; y++) {
      for (let x = 0; x < 25; x++) {
        h ^= x * 31 + y * 17
        h = Math.imul(h, 16777619)
        if ((h >>> 0) % 2) c.fillRect(28 + x * cell, 72 + y * cell, cell, cell)
      }
    }
    // The three finder squares in the corners.
    for (const [fx, fy] of [[28, 72], [180, 72], [28, 224]]) {
      c.fillStyle = '#111111'
      c.fillRect(fx, fy, 48, 48)
      c.fillStyle = '#ffffff'
      c.fillRect(fx + 8, fy + 8, 32, 32)
      c.fillStyle = '#111111'
      c.fillRect(fx + 16, fy + 16, 16, 16)
    }
    c.fillStyle = '#1f2a6b'
    c.font = '600 22px Sora, system-ui, sans-serif'
    c.fillText('csmt@aura', 70, 320)
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  useEffect(() => () => tex.dispose(), [tex])
  return tex
}

/** Pay by scanning the code on the stand, or tapping a card on the machine beside it. */
export function PaymentWindows({ rm, mats }: { rm: RailMats; mats: AirMats }) {
  const d = placeFor('payment')!
  const tex = useQrTexture()
  const qr = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.45 }), [tex])
  const screen = useMemo(() => new THREE.MeshStandardMaterial({ color: '#081018', emissive: '#3EE6D2', emissiveIntensity: 0.6 }), [])
  useEffect(() => () => [qr, screen].forEach((m) => m.dispose()), [qr, screen])
  const paid = useRail((s) => s.paid)
  const tapping = useRail((s) => s.tapping)
  const use = useAt('payment')
  const slip = useRef<THREE.Mesh>(null)
  const grown = useRef(0)
  useFrame((_, dt) => {
    // The receipt feeds out of the machine once the bank has said yes.
    grown.current = Math.max(0, Math.min(1, grown.current + (paid ? dt * 0.8 : -dt * 3)))
    if (slip.current) {
      slip.current.scale.y = Math.max(0.001, grown.current)
      slip.current.position.y = 0.1 + grown.current * 0.16
    }
    screen.emissive.set(tapping ? '#ffb547' : paid ? '#57e389' : '#3EE6D2')
  })
  const pay = () =>
    use(() => {
      const s = rail.get()
      if (s.paid || s.tapping) return
      rail.set({ tapping: true })
      window.setTimeout(() => rail.set({ tapping: false, paid: true }), 1400)
    })
  return (
    <>
      <Windows step="payment" rm={rm} mats={mats} label="PAYMENT" sub="भुगतान" />
      <group position={[d.x, 0, d.z]} rotation-y={d.facing}>
        {/* The stand with the code on it, and the card machine. */}
        <group
          position={[-0.7, 1.11, 0.2]}
          onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); pointer(true) }}
          onPointerOut={() => pointer(false)}
          onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); pay() }}
        >
          <B p={[0, 0.02, 0]} s={[0.4, 0.04, 0.24]} m={mats.dark} />
          <mesh position={[0, 0.33, -0.02]} rotation-x={-0.12} material={qr}><planeGeometry args={[0.46, 0.6]} /></mesh>
          <mesh position={[0, 0.33, -0.035]} rotation-x={-0.12} material={mats.dark}><planeGeometry args={[0.5, 0.64]} /></mesh>
        </group>
        <group
          position={[0.6, 1.11, 0.25]}
          onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); pointer(true) }}
          onPointerOut={() => pointer(false)}
          onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); pay() }}
        >
          <B p={[0, 0.06, 0]} s={[0.22, 0.12, 0.34]} m={mats.dark} />
          <mesh position={[0, 0.125, -0.06]} rotation-x={-Math.PI / 2} material={screen}><planeGeometry args={[0.16, 0.12]} /></mesh>
          <mesh ref={slip} position={[0, 0.1, -0.17]} material={rm.limestone}><boxGeometry args={[0.12, 0.32, 0.005]} /></mesh>
        </group>
        {paid && <Words text="PAID ✓" p={[0, 2.25, 0.3]} height={0.4} color="#57e389" glow={1.8} />}
        {!paid && <Words text={tapping ? 'WAITING FOR BANK…' : 'SCAN · TAP'} p={[0, 2.25, 0.3]} height={0.26} color="#3EE6D2" glow={1.4} />}
      </group>
    </>
  )
}

/** One thing on the stall's counter, made of a few small shapes. */
function SnackProp({ id, rm, mats }: { id: string; rm: RailMats; mats: AirMats }) {
  switch (id) {
    case 'chai':
      return (
        <>
          <C p={[-0.06, 0.06, 0]} r={0.035} r2={0.028} h={0.12} m={mats.glass} />
          <C p={[-0.06, 0.045, 0]} r={0.03} r2={0.026} h={0.08} m={rm.chai} />
          <C p={[0.06, 0.045, 0.02]} r={0.03} r2={0.026} h={0.08} m={rm.chai} />
        </>
      )
    case 'vadapav':
      return (
        <>
          <mesh position={[0, 0.04, 0]} scale={[1, 0.6, 1]} material={rm.bun}><sphereGeometry args={[0.09, 12, 8]} /></mesh>
          <C p={[0, 0.005, 0]} r={0.13} h={0.01} m={rm.leafPlate} />
        </>
      )
    case 'samosa':
      return (
        <>
          {[-0.06, 0.06].map((x) => <mesh key={x} position={[x, 0.05, 0]} rotation-y={x * 8} material={rm.bun}><coneGeometry args={[0.06, 0.1, 3]} /></mesh>)}
          <C p={[0, 0.005, 0]} r={0.14} h={0.01} m={rm.leafPlate} />
        </>
      )
    case 'poha':
      return (
        <>
          <C p={[0, 0.02, 0]} r={0.11} h={0.04} m={mats.steel} />
          <mesh position={[0, 0.04, 0]} scale={[1, 0.3, 1]} material={rm.edge}><sphereGeometry args={[0.09, 12, 8]} /></mesh>
        </>
      )
    case 'water':
      return (
        <>
          <C p={[0, 0.13, 0]} r={0.04} h={0.26} m={mats.glass} />
          <C p={[0, 0.28, 0]} r={0.02} h={0.04} m={mats.bag} />
        </>
      )
    case 'chips':
      return <B p={[0, 0.11, 0]} s={[0.16, 0.22, 0.05]} m={rm.edge} />
    case 'thali':
      return (
        <>
          <C p={[0, 0.01, 0]} r={0.16} h={0.02} m={mats.steel} />
          {[0, 2.1, 4.2].map((a) => <C key={a} p={[Math.sin(a) * 0.09, 0.03, Math.cos(a) * 0.09]} r={0.04} h={0.03} m={a ? rm.chai : rm.edge} />)}
        </>
      )
    case 'biryani':
      return <B p={[0, 0.05, 0]} s={[0.2, 0.1, 0.14]} m={mats.steel} />
    default:
      return null
  }
}

/** The chai stall in the middle of the hall: a teak cart under a red awning, things to eat on top. */
export function ChaiStall({ rm, mats }: { rm: RailMats; mats: AirMats }) {
  const d = placeFor('chai')!
  const snacks = useRail((s) => s.snacks)
  const over = useRail((s) => s.over)
  const use = useAt('chai')
  const steam = useRef<THREE.Group>(null)
  const steamMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false }), [])
  const ring = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3EE6D2', emissive: '#3EE6D2', emissiveIntensity: 2 }), [])
  useEffect(() => () => [steamMat, ring].forEach((m) => m.dispose()), [steamMat, ring])
  useFrame(({ clock }) => {
    steam.current?.children.forEach((puff, i) => {
      const t = (clock.elapsedTime * 0.5 + i / 3) % 1
      puff.position.set(Math.sin(t * 6 + i) * 0.05, 1.55 + t * 0.7, -0.45)
      puff.scale.setScalar(0.05 + t * 0.12)
    })
    steamMat.opacity = 0.3
  })
  const spots = span(SNACKS.length, -d.width / 2 + 0.35, d.width / 2 - 0.35)
  return (
    <group position={[d.x, 0, d.z]} rotation-y={d.facing}>
      <Merged>
        <B p={[0, 0.5, 0]} s={[d.width, 1, d.depth]} m={rm.teak} />
        <B p={[0, 1.02, 0]} s={[d.width + 0.1, 0.05, d.depth + 0.1]} m={mats.steel} />
        <B p={[0, 0.5, d.depth / 2 + 0.01]} s={[d.width - 0.3, 0.6, 0.02]} m={rm.cloth} />
        {[-1, 1].map((sx) => [-1, 1].map((sz) => <C key={`${sx}${sz}`} p={[sx * (d.width / 2 - 0.08), 1.9, sz * (d.depth / 2 - 0.08)]} r={0.05} h={1.8} m={mats.brass} />))}
        <mesh position={[0, 2.95, 0.15]} rotation-x={0.14} material={rm.cloth}><boxGeometry args={[d.width + 0.6, 0.06, d.depth + 0.9]} /></mesh>
        <B p={[0, 2.78, d.depth / 2 + 0.55]} s={[d.width + 0.6, 0.22, 0.04]} m={rm.limestone} />
        <B p={[0, 3.45, -0.2]} s={[d.width - 0.4, 0.62, 0.1]} m={rm.led} />
        {/* The stove and the big kettle on it, and a row of chips packets hung from the awning. */}
        <B p={[-1.2, 1.12, -0.45]} s={[0.6, 0.14, 0.5]} m={mats.dark} />
        <C p={[-1.2, 1.36, -0.45]} r={0.22} r2={0.26} h={0.36} m={rm.kettle} />
        <mesh position={[-0.98, 1.42, -0.45]} rotation-z={-1} material={rm.kettle}><cylinderGeometry args={[0.03, 0.04, 0.28, 8]} /></mesh>
        {span(9, -d.width / 2 + 0.3, d.width / 2 - 0.3).map((x) => <B key={x} p={[x, 2.45, d.depth / 2 + 0.45]} s={[0.22, 0.32, 0.04]} m={x > 0 ? rm.edge : rm.saffron} />)}
      </Merged>
      <Words text="CHAI · VADA PAV · NASHTA" p={[0, 3.45, -0.14]} height={0.34} color="#ffb547" glow={1.8} />
      <group ref={steam}>
        {[0, 1, 2].map((i) => <mesh key={i} material={steamMat}><sphereGeometry args={[1, 8, 6]} /></mesh>)}
      </group>
      {/* The vendor, behind the counter. */}
      <group position={[0.4, 0, -d.depth / 2 - 0.35]}>
        <mesh position={[0, 1.05, 0]} material={mats.cloth}><capsuleGeometry args={[0.23, 0.55, 4, 8]} /></mesh>
        <mesh position={[0, 1.62, 0]} material={mats.skin}><sphereGeometry args={[0.15, 10, 8]} /></mesh>
      </group>
      {SNACKS.map((s, i) => {
        const mine = snacks.includes(s.id)
        const hot = over === `snack:${s.id}`
        return (
          <group
            key={s.id}
            position={[spots[i], 1.05 + (mine ? 0.06 : 0), 0.45]}
            scale={hot ? 1.25 : 1}
            onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); pointer(true); rail.set({ over: `snack:${s.id}` }) }}
            onPointerOut={() => { pointer(false); if (rail.get().over === `snack:${s.id}`) rail.set({ over: null }) }}
            onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); use(() => toggleSnack(s.id)) }}
          >
            <SnackProp id={s.id} rm={rm} mats={mats} />
            <mesh visible={false}><boxGeometry args={[0.4, 0.4, 0.5]} /></mesh>
            {mine && <mesh position={[0, 0.003, 0]} rotation-x={-Math.PI / 2} material={ring}><ringGeometry args={[0.17, 0.2, 24]} /></mesh>}
            {(hot || mine) && <Words text={`${s.name} ₹${s.rupees}`} p={[0, 0.5, 0]} height={0.13} color={mine ? '#3EE6D2' : '#ffffff'} glow={1.2} />}
          </group>
        )
      })}
    </group>
  )
}
