// The six counters of the concourse. Each one is the control it stands for: the route is chosen on
// a lit map, the bag is weighed on a scale, the meal is taken off the hot counter, the coupon is a
// card you turn over, the card is tapped on the terminal.

import { useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { AIRPORTS, onMap, type Airport } from '../data/airports'
import { clock, flightsOn, span, type Flight } from '../data/flights'
import { BAG_ALLOWANCE, BAG_BANDS, COUPONS, MEALS, couponFits, overweight } from '../journey'
import { air, takeFlight, toggleMeal, useAir } from '../store'
import type { AirMats } from './mats'
import { B, C, Downlight, span as rowOf, Words, type Vec3 } from './parts'
import { normalOf, type Desk } from './terminal'

const TOP = 1.06

/** The plinth, its stone top and the lit sign that hangs over every counter. */
export function DeskBody({ desk, mats, children }: { desk: Desk; mats: AirMats; children?: React.ReactNode }) {
  const [nx, nz] = normalOf(desk)
  const along = Math.abs(nz) > 0.5
  const sx = along ? desk.width : desk.depth
  const sz = along ? desk.depth : desk.width
  const sign = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#0b0d12', emissive: new THREE.Color(desk.tint), emissiveIntensity: 1.5, roughness: 0.45 }),
    [desk.tint],
  )
  return (
    <group position={[desk.x, 0, desk.z]}>
      <B p={[0, TOP / 2, 0]} s={[sx, TOP, sz]} m={mats.desk} />
      <B p={[0, TOP + 0.04, 0]} s={[sx + 0.22, 0.08, sz + 0.22]} m={mats.stone} />
      {/* A brass edge under the stone top and a kick rail at the foot, as a good counter has. */}
      <B p={[0, TOP - 0.03, 0]} s={[sx + 0.26, 0.04, sz + 0.26]} m={mats.brass} />
      <B p={[0, 0.07, 0]} s={[sx + 0.1, 0.1, sz + 0.1]} m={mats.brass} />
      {/* A lit ribbon along the front edge, so the desk reads from down the hall. */}
      <B p={[nx * (sx / 2 + 0.03), 0.42, nz * (sz / 2 + 0.03)]} s={along ? [sx * 0.96, 0.07, 0.04] : [0.04, 0.07, sz * 0.96]} m={sign} />
      {/* The hanging sign board. */}
      <group position={[nx * 1.4, 4.3, nz * 1.4]} rotation-y={desk.facing}>
        <B p={[0, 0, 0]} s={[desk.width * 0.8, 1.1, 0.12]} m={mats.board} />
        <B p={[0, 0, 0.01]} s={[desk.width * 0.8 + 0.1, 1.2, 0.1]} m={mats.brass} />
        <Words text={desk.label.toUpperCase()} p={[0, 0, 0.08]} height={0.52} color={desk.tint} glow={1.4} />
        <B p={[0, 0, -0.1]} s={[desk.width * 0.8, 1.1, 0.02]} m={sign} />
      </group>
      {[-1, 1].map((s) => (
        <C key={s} p={[nx * 1.4 + (along ? s * desk.width * 0.36 : 0), 7.6, nz * 1.4 + (along ? 0 : s * desk.width * 0.36)]} r={0.03} h={5.5} m={mats.steel} />
      ))}
      <Downlight p={[nx * 2.4, 5.2, nz * 2.4]} power={26} />
      {children}
    </group>
  )
}

/** Somebody behind the counter: enough of a person to make the desk look staffed. */
function Agent({ p, mats, r = 0 }: { p: Vec3; mats: AirMats; r?: number }) {
  const head = useRef<THREE.Group>(null)
  useFrame(({ clock: c }) => {
    if (head.current) head.current.rotation.y = Math.sin(c.elapsedTime * 0.7 + p[0]) * 0.22
  })
  return (
    <group position={p} rotation-y={r}>
      <C p={[0, 0.62, 0]} r={0.2} h={1.24} r2={0.24} m={mats.cloth} />
      <group ref={head} position={[0, 1.42, 0]}>
        <mesh material={mats.skin} castShadow><sphereGeometry args={[0.15, 16, 12]} /></mesh>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------- the ticket counter

/** The lit map of India the trip is chosen on, laid flat on a table in front of the desk. */
function RouteTable({ mats, at }: { mats: AirMats; at: Vec3 }) {
  const from = useAir((s) => s.from)
  const to = useAir((s) => s.to)
  const over = useAir((s) => s.over)
  // The map is 7 m across; the country fits inside it.
  const W = 3.4
  const glow = useMemo(() => new THREE.MeshBasicMaterial({ color: '#4FA8FF', transparent: true, opacity: 0.5 }), [])
  const hot = useMemo(() => new THREE.MeshBasicMaterial({ color: '#FFB547' }), [])
  const cool = useMemo(() => new THREE.MeshBasicMaterial({ color: '#8fd3ff' }), [])
  const arc = useMemo(() => {
    const a = AIRPORTS.find((p) => p.code === from)
    const b = AIRPORTS.find((p) => p.code === to)
    if (!a || !b) return null
    const [ax, ay] = onMap(a)
    const [bx, by] = onMap(b)
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 28; i++) {
      const t = i / 28
      pts.push(new THREE.Vector3(
        (ax + (bx - ax) * t) * W,
        Math.sin(Math.PI * t) * 0.55,
        -(ay + (by - ay) * t) * W,
      ))
    }
    return new THREE.CatmullRomCurve3(pts)
  }, [from, to])

  const place = (a: Airport): Vec3 => {
    const [x, y] = onMap(a)
    return [x * W, 0.06, -y * W]
  }
  return (
    <group position={at}>
      {/* The table the map is lit on. */}
      <B p={[0, 0.48, 0]} s={[W * 2 + 0.7, 0.96, W * 2 + 0.7]} m={mats.dark} />
      <mesh position={[0, 0.98, 0]} rotation-x={-Math.PI / 2} material={mats.board}>
        <planeGeometry args={[W * 2 + 0.5, W * 2 + 0.5]} />
      </mesh>
      <group position={[0, 0.99, 0]}>
        {/* A faint grid, so the map reads as a map. */}
        {rowOf(9, -W, W).map((g) => (
          <group key={g}>
            <mesh position={[g, 0.001, 0]} rotation-x={-Math.PI / 2} material={glow}><planeGeometry args={[0.012, W * 2]} /></mesh>
            <mesh position={[0, 0.001, g]} rotation-x={-Math.PI / 2} material={glow}><planeGeometry args={[W * 2, 0.012]} /></mesh>
          </group>
        ))}
        {AIRPORTS.map((a) => {
          const chosen = a.code === from || a.code === to
          const lit = chosen || over === `pin-${a.code}`
          return (
            <group key={a.code} position={place(a)}>
              <mesh
                material={chosen ? hot : cool}
                onPointerOver={(e) => { e.stopPropagation(); air.set({ over: `pin-${a.code}` }) }}
                onPointerOut={() => air.get().over === `pin-${a.code}` && air.set({ over: null })}
                onClick={(e) => {
                  e.stopPropagation()
                  const s = air.get()
                  // First pin sets where you fly from, the next sets where you fly to.
                  if (!s.from || (s.from && s.to)) air.set({ from: a.code, to: null, flight: null, paid: false })
                  else if (a.code !== s.from) air.set({ to: a.code, flight: null, paid: false })
                }}
              >
                <sphereGeometry args={[lit ? 0.1 : 0.06, 12, 10]} />
              </mesh>
              {lit && <Words text={a.code} p={[0, 0.26, 0]} height={0.17} color={chosen ? '#FFB547' : '#cfe8ff'} glow={1.6} r={0} />}
              <pointLight position={[0, 0.12, 0]} color={chosen ? '#FFB547' : '#4FA8FF'} intensity={chosen ? 0.6 : 0.12} distance={1.2} />
            </group>
          )
        })}
        {arc && (
          <mesh material={hot}>
            <tubeGeometry args={[arc, 40, 0.028, 7, false]} />
          </mesh>
        )}
      </group>
      <Words text={from && to ? `${from} → ${to}` : from ? `${from} → tap where you are going` : 'Tap where you are flying from'} p={[0, 1.42, W + 0.1]} height={0.2} color="#9fd8ff" glow={1.2} />
    </group>
  )
}

/** One flight, as a boarding-pass slip lying on the desk, ready to be picked up. */
function Slip({ flight, p, chosen }: { flight: Flight; p: Vec3; chosen: boolean }) {
  const group = useRef<THREE.Group>(null)
  const over = useAir((s) => s.over === `slip-${flight.id}`)
  useFrame((_, dt) => {
    if (!group.current) return
    const want = chosen ? 0.34 : over ? 0.16 : 0
    group.current.position.y += (want - group.current.position.y) * Math.min(1, dt * 8)
    group.current.rotation.z += ((chosen ? -0.12 : 0) - group.current.rotation.z) * Math.min(1, dt * 8)
  })
  const paper = useMemo(
    () => new THREE.MeshStandardMaterial({ color: chosen ? '#fff6e2' : '#f4f5f7', roughness: 0.75, emissive: new THREE.Color(flight.airline.trim), emissiveIntensity: chosen ? 0.22 : over ? 0.12 : 0 }),
    [chosen, over, flight.airline.trim],
  )
  const tail = useMemo(() => new THREE.MeshStandardMaterial({ color: flight.airline.paint, roughness: 0.5 }), [flight.airline.paint])
  return (
    <group position={p}>
      <group
        ref={group}
        onPointerOver={(e) => { e.stopPropagation(); air.set({ over: `slip-${flight.id}` }) }}
        onPointerOut={() => air.get().over === `slip-${flight.id}` && air.set({ over: null })}
        onClick={(e) => { e.stopPropagation(); takeFlight(flight) }}
      >
        <B p={[0, 0, 0]} s={[1.5, 0.022, 0.72]} m={paper} />
        <B p={[-0.63, 0.013, 0]} s={[0.24, 0.004, 0.72]} m={tail} />
        <Words text={clock(flight.departs)} p={[-0.3, 0.02, -0.19]} height={0.15} color="#1b2230" r={0} />
        <Words text={`${flight.number}`} p={[-0.28, 0.02, 0.02]} height={0.085} color="#5d6676" r={0} />
        <Words text={span(flight.minutes)} p={[-0.3, 0.02, 0.21]} height={0.08} color="#5d6676" r={0} />
        <Words text={`₹${flight.fare.toLocaleString('en-IN')}`} p={[0.42, 0.02, -0.17]} height={0.13} color="#1b2230" r={0} />
        <Words text={flight.aircraft} p={[0.4, 0.02, 0.1]} height={0.07} color="#7b8494" r={0} />
      </group>
    </group>
  )
}

export function TicketCounter({ desk, mats }: { desk: Desk; mats: AirMats }) {
  const from = useAir((s) => s.from)
  const to = useAir((s) => s.to)
  const day = useAir((s) => s.day)
  const chosen = useAir((s) => s.flight?.id ?? null)
  const flights = useMemo(() => (from && to && day ? flightsOn(from, to, day) : []), [from, to, day])
  const [nx] = normalOf(desk)
  return (
    <>
      <DeskBody desk={desk} mats={mats}>
        {/* The slips are laid out along the desk top, in the order they leave. */}
        {flights.slice(0, 6).map((f, i) => (
          <Slip
            key={f.id}
            flight={f}
            chosen={f.id === chosen}
            p={[nx * 0.5, TOP + 0.1, rowOf(Math.min(6, flights.length), -desk.width / 2 + 1, desk.width / 2 - 1)[i]]}
          />
        ))}
        {!flights.length && (
          <Words text="Choose a route on the map" p={[nx * 0.9, TOP + 0.45, 0]} height={0.22} r={desk.facing} color="#8aa0bd" />
        )}
        {rowOf(3, -desk.width / 2 + 2, desk.width / 2 - 2).map((z) => (
          <Agent key={z} p={[-nx * 1.1, 0, z]} mats={mats} r={desk.facing} />
        ))}
      </DeskBody>
      <RouteTable mats={mats} at={[desk.x + nx * 7.2, 0, desk.z]} />
    </>
  )
}

// ---------------------------------------------------------------- the baggage drop

export function BaggageCounter({ desk, mats }: { desk: Desk; mats: AirMats }) {
  const bagKg = useAir((s) => s.bagKg)
  const extra = useAir((s) => s.bagExtra)
  const belt = useAir((s) => s.belt)
  const over = overweight({ ...air.get() })
  const [nx] = normalOf(desk)
  const bag = useRef<THREE.Group>(null)
  const needle = useRef<THREE.Group>(null)
  const rollers = useRef<THREE.Group>(null)
  useFrame(({ clock: c }, dt) => {
    if (bag.current) {
      // Waiting on the scale, then carried away down the belt once it is accepted.
      const want = belt ? -desk.width / 2 - 3 : 0
      bag.current.position.z += (want - bag.current.position.z) * Math.min(1, dt * 1.4)
      bag.current.position.y = 1.22 + (belt ? Math.sin(c.elapsedTime * 9) * 0.012 : 0)
    }
    if (needle.current) {
      // The needle settles on the weight instead of snapping to it.
      const want = -Math.PI * 0.72 + (Math.min(40, bagKg) / 40) * Math.PI * 1.44
      needle.current.rotation.z += (want - needle.current.rotation.z) * Math.min(1, dt * 4)
    }
    if (rollers.current && belt) rollers.current.rotation.x = c.elapsedTime * 6
  })
  const dialFace = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f7f4ec', roughness: 0.5, emissive: '#2a2f38', emissiveIntensity: 0.25 }), [])
  const hot = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ff6b5e', emissive: '#ff6b5e', emissiveIntensity: 1.1, roughness: 0.4 }), [])
  const good = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3EE6D2', emissive: '#3EE6D2', emissiveIntensity: 1.1, roughness: 0.4 }), [])
  return (
    <DeskBody desk={desk} mats={mats}>
      {/* The scale: a steel plate let into the desk top, with the bag on it. */}
      <B p={[nx * 0.2, TOP + 0.1, 1.8]} s={[1.5, 0.1, 1.5]} m={mats.steel} />
      <group ref={bag} position={[nx * 0.2, 1.22, 1.8]}>
        <B p={[0, 0.3, 0]} s={[0.78, 0.6, 0.42]} m={mats.bag} />
        <B p={[0, 0.3, 0.22]} s={[0.6, 0.42, 0.03]} m={mats.dark} />
        <C p={[0, 0.66, 0]} r={0.03} h={0.2} m={mats.dark} rot={0} />
        <B p={[0, 0.62, 0]} s={[0.28, 0.05, 0.05]} m={mats.dark} />
      </group>
      {/* The belt away into the hatch, with its rubber flaps. */}
      <B p={[nx * 0.2, TOP - 0.04, -desk.width / 2 - 0.6]} s={[1.5, 0.12, 4]} m={mats.rubber} />
      <group ref={rollers} position={[nx * 0.2, TOP - 0.04, -desk.width / 2 - 0.6]}>
        {rowOf(7, -1.8, 1.8).map((z) => (
          <mesh key={z} position={[0, 0.08, z]} rotation-z={Math.PI / 2} material={mats.steel}>
            <cylinderGeometry args={[0.06, 0.06, 1.46, 10]} />
          </mesh>
        ))}
      </group>
      <B p={[nx * 0.2, TOP + 0.5, -desk.width / 2 - 2.7]} s={[1.9, 1.3, 0.3]} m={mats.dark} />
      {rowOf(5, -0.6, 0.6).map((x) => (
        <B key={x} p={[nx * 0.2 + x, TOP + 0.3, -desk.width / 2 - 2.55]} s={[0.22, 0.7, 0.03]} m={mats.rubber} />
      ))}
      {/* The dial, reading what the scale says. */}
      <group position={[nx * 1.0, TOP + 1.25, 1.8]} rotation-y={desk.facing}>
        <C p={[0, 0, 0]} r={0.6} h={0.1} m={dialFace} rot={0} sides={28} />
        <group ref={needle} position={[0, 0.07, 0]}>
          <B p={[0, 0, -0.22]} s={[0.035, 0.02, 0.44]} m={over > 0 ? hot : good} />
        </group>
        <Words text={`${bagKg.toFixed(1)} kg`} p={[0, 0.07, 0.3]} height={0.16} color={over > 0 ? '#ff8c82' : '#2a2f38'} r={0} />
        <Words text={`Allowance ${BAG_ALLOWANCE + extra} kg`} p={[0, 0.07, 0.44]} height={0.08} color="#6c7382" r={0} />
      </group>
      {/* The weight bands, as plaques on the desk you press. */}
      {BAG_BANDS.map((band, i) => {
        const taken = extra === band.extra
        return (
          <group key={band.extra} position={[nx * 0.6, TOP + 0.1, rowOf(3, -1.6, -4.4)[i]]}>
            <mesh
              material={taken ? good : mats.stone}
              onPointerOver={(e) => { e.stopPropagation(); air.set({ over: `band-${band.extra}` }) }}
              onPointerOut={() => air.get().over === `band-${band.extra}` && air.set({ over: null })}
              onClick={(e) => { e.stopPropagation(); air.set({ bagExtra: taken ? 0 : band.extra, paid: false }) }}
            >
              <boxGeometry args={[1.1, 0.06, 1.1]} />
            </mesh>
            <Words text={`+${band.extra} kg`} p={[0, 0.05, -0.18]} height={0.17} color={taken ? '#06201d' : '#dfe4ec'} r={0} />
            <Words text={`₹${band.rupees.toLocaleString('en-IN')}`} p={[0, 0.05, 0.14]} height={0.12} color={taken ? '#06201d' : '#9aa3b2'} r={0} />
          </group>
        )
      })}
      <Agent p={[-nx * 1.1, 0, 2.4]} mats={mats} r={desk.facing} />
      <Agent p={[-nx * 1.1, 0, -1.6]} mats={mats} r={desk.facing} />
    </DeskBody>
  )
}

// ---------------------------------------------------------------- the food counter

export function FoodCounter({ desk, mats }: { desk: Desk; mats: AirMats }) {
  const meals = useAir((s) => s.meals)
  const [nx] = normalOf(desk)
  const dishColours = ['#d8a13a', '#9c4a2a', '#c9772f', '#efe6cf', '#d4b68a', '#8a5a33', '#4a2f1e', '#c25d7a']
  const tray = useMemo(() => rowOf(4, -1.2, 1.2), [])
  return (
    <DeskBody desk={desk} mats={mats}>
      {/* The hot counter, under its glass guard. */}
      <B p={[nx * 0.1, TOP + 0.08, 0]} s={[1.3, 0.1, desk.width - 1]} m={mats.steel} />
      <mesh position={[nx * 1.0, TOP + 0.72, 0]} rotation-y={desk.facing} material={mats.glass}>
        <planeGeometry args={[desk.width - 1, 1.1]} />
      </mesh>
      {MEALS.map((meal, i) => {
        const taken = meals.includes(meal.id)
        const z = rowOf(MEALS.length, -desk.width / 2 + 0.9, desk.width / 2 - 0.9)[i]
        const colour = dishColours[i % dishColours.length]
        return (
          <group key={meal.id} position={[nx * 0.1, TOP + 0.14, z]}>
            <mesh
              material={mats.steel}
              onPointerOver={(e) => { e.stopPropagation(); air.set({ over: `meal-${meal.id}` }) }}
              onPointerOut={() => air.get().over === `meal-${meal.id}` && air.set({ over: null })}
              onClick={(e) => { e.stopPropagation(); toggleMeal(meal.id) }}
            >
              <boxGeometry args={[1.0, 0.12, 1.0]} />
            </mesh>
            <mesh position={[0, 0.08, 0]}>
              <cylinderGeometry args={[0.34, 0.3, 0.12, 18]} />
              <meshStandardMaterial color={colour} roughness={0.65} emissive={colour} emissiveIntensity={taken ? 0.5 : 0.12} />
            </mesh>
            <Words text={meal.name} p={[nx * 0.78, 0.2, 0]} height={0.12} color={taken ? '#FFB547' : '#cfd6e2'} r={desk.facing} glow={taken ? 1.2 : 0} />
            <Words text={`₹${meal.rupees}`} p={[nx * 0.78, 0.06, 0]} height={0.1} color="#93a0b2" r={desk.facing} />
          </group>
        )
      })}
      {/* What has been taken, stacked on a tray at the end of the counter. */}
      <group position={[nx * 0.3, TOP + 0.12, desk.width / 2 + 1.4]}>
        <B p={[0, 0, 0]} s={[1.5, 0.06, 1.1]} m={mats.tray} />
        {meals.slice(0, 4).map((id, i) => (
          <mesh key={id} position={[tray[i] * 0.4, 0.1, 0]}>
            <cylinderGeometry args={[0.2, 0.18, 0.1, 14]} />
            <meshStandardMaterial color={dishColours[MEALS.findIndex((m) => m.id === id) % dishColours.length]} roughness={0.6} />
          </mesh>
        ))}
        <Words text={meals.length ? `Tray · ${meals.length}` : 'Tray'} p={[0, 0.06, 0.68]} height={0.14} color="#f0d3a0" r={0} />
      </group>
      <Agent p={[-nx * 1.2, 0, 1.4]} mats={mats} r={desk.facing} />
      <Agent p={[-nx * 1.2, 0, -2.6]} mats={mats} r={desk.facing} />
    </DeskBody>
  )
}

// ---------------------------------------------------------------- the coupons desk

export function CouponsCounter({ desk, mats }: { desk: Desk; mats: AirMats }) {
  const taken = useAir((s) => s.coupon)
  const [nx] = normalOf(desk)
  const [turned, setTurned] = useState<string[]>([])
  return (
    <DeskBody desk={desk} mats={mats}>
      {COUPONS.map((coupon, i) => {
        const z = rowOf(COUPONS.length, -desk.width / 2 + 1.2, desk.width / 2 - 1.2)[i]
        const faceUp = turned.includes(coupon.code) || taken === coupon.code
        const fits = couponFits(air.get(), coupon.code)
        return (
          <Card
            key={coupon.code}
            mats={mats}
            p={[nx * 0.3, TOP + 0.12, z]}
            facing={desk.facing}
            faceUp={faceUp}
            chosen={taken === coupon.code}
            code={coupon.code}
            blurb={faceUp ? (fits.ok ? fits.why : fits.why) : 'Turn it over'}
            can={fits.ok}
            onPick={() => {
              if (!faceUp) return setTurned((t) => [...t, coupon.code])
              if (!fits.ok) return
              air.set({ coupon: taken === coupon.code ? null : coupon.code, paid: false })
            }}
          />
        )
      })}
      <Words text="Turn a card over" p={[nx * 1.1, TOP + 0.7, 0]} height={0.2} r={desk.facing} color="#c4b0ff" glow={1} />
      <Agent p={[-nx * 1.1, 0, 0]} mats={mats} r={desk.facing} />
    </DeskBody>
  )
}

function Card({ mats, p, facing, faceUp, chosen, code, blurb, can, onPick }: { mats: AirMats; p: Vec3; facing: number; faceUp: boolean; chosen: boolean; code: string; blurb: string; can: boolean; onPick: () => void }) {
  const group = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (!group.current) return
    const want = faceUp ? 0 : Math.PI
    let turn = group.current.rotation.z
    turn += (want - turn) * Math.min(1, dt * 7)
    group.current.rotation.z = turn
    const lift = chosen ? 0.3 : 0
    group.current.position.y += (lift - group.current.position.y) * Math.min(1, dt * 8)
  })
  const front = useMemo(
    () => new THREE.MeshStandardMaterial({ color: chosen ? '#efe4ff' : '#f6f7fa', roughness: 0.6, emissive: new THREE.Color('#9B7BFF'), emissiveIntensity: chosen ? 0.4 : can ? 0.14 : 0 }),
    [chosen, can],
  )
  return (
    <group position={p} rotation-y={facing}>
      <group ref={group} onClick={(e) => { e.stopPropagation(); onPick() }}>
        <B p={[0, 0, 0]} s={[1.5, 0.02, 0.95]} m={front} />
        <B p={[0, -0.012, 0]} s={[1.5, 0.004, 0.95]} m={mats.dark} />
        <Words text={code} p={[0, 0.02, -0.2]} height={0.16} color={can ? '#3a2b6b' : '#9aa3b2'} />
        <Words text={blurb} p={[0, 0.02, 0.14]} height={0.1} color={can ? '#6b5aa8' : '#aab3c0'} />
      </group>
    </group>
  )
}

// ---------------------------------------------------------------- the payment counter

export function PaymentCounter({ desk, mats }: { desk: Desk; mats: AirMats }) {
  const paid = useAir((s) => s.paid)
  const tapping = useAir((s) => s.tapping)
  const [nx] = normalOf(desk)
  const card = useRef<THREE.Group>(null)
  const receipt = useRef<THREE.Mesh>(null)
  useFrame(({ clock: c }, dt) => {
    if (card.current) {
      // The card lifts to the reader while it is being taken.
      const want = tapping ? 0.72 : 0.12
      card.current.position.y += (want - card.current.position.y) * Math.min(1, dt * 6)
      card.current.rotation.x += ((tapping ? -0.5 : 0) - card.current.rotation.x) * Math.min(1, dt * 6)
    }
    if (receipt.current) {
      // The receipt creeps out of the printer once it is paid.
      const want = paid ? 0.5 : 0.005
      receipt.current.scale.z += (want - receipt.current.scale.z) * Math.min(1, dt * 2.2)
      receipt.current.position.z = -0.28 - receipt.current.scale.z * 0.9
      receipt.current.visible = receipt.current.scale.z > 0.02
    }
    if (tapping && !paid && c.elapsedTime) void 0
  })
  const screen = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#06202a', emissive: new THREE.Color(paid ? '#3EE6D2' : tapping ? '#FFB547' : '#4FA8FF'), emissiveIntensity: 1.5, roughness: 0.3 }),
    [paid, tapping],
  )
  return (
    <DeskBody desk={desk} mats={mats}>
      {/* The card terminal, on its little stand. */}
      <group position={[nx * 0.5, TOP + 0.1, 0.6]} rotation-y={desk.facing}>
        <C p={[0, 0.06, 0]} r={0.26} h={0.12} m={mats.dark} sides={20} />
        <group rotation-x={-0.5} position={[0, 0.3, 0]}>
          <B p={[0, 0, 0]} s={[0.5, 0.72, 0.1]} m={mats.dark} />
          <mesh position={[0, 0.12, 0.055]} material={screen}><planeGeometry args={[0.4, 0.34]} /></mesh>
          <Words text={paid ? 'PAID' : tapping ? 'READING…' : 'TAP HERE'} p={[0, 0.12, 0.062]} height={0.085} color="#04131a" />
          {/* The keypad. */}
          {rowOf(3, -0.13, 0.13).map((x) => rowOf(3, -0.1, -0.26).map((y) => (
            <B key={`${x}-${y}`} p={[x, y, 0.055]} s={[0.09, 0.06, 0.012]} m={mats.steel} />
          )))}
        </group>
        <group
          ref={card}
          position={[0.46, 0.12, 0]}
          onPointerOver={(e) => { e.stopPropagation(); air.set({ over: 'card' }) }}
          onPointerOut={() => air.get().over === 'card' && air.set({ over: null })}
          onClick={(e) => {
            e.stopPropagation()
            if (paid || tapping) return
            air.set({ tapping: true })
            window.setTimeout(() => air.set({ tapping: false, paid: true }), 1400)
          }}
        >
          <mesh castShadow>
            <boxGeometry args={[0.56, 0.018, 0.35]} />
            <meshStandardMaterial color="#1d2b4a" roughness={0.35} metalness={0.4} emissive="#4FA8FF" emissiveIntensity={tapping ? 0.8 : 0.2} />
          </mesh>
          <B p={[-0.16, 0.012, -0.06]} s={[0.12, 0.004, 0.1]} m={mats.steel} />
        </group>
      </group>
      {/* The printer, and the receipt coming out of it. */}
      <group position={[nx * 0.4, TOP + 0.1, -2.2]} rotation-y={desk.facing}>
        <B p={[0, 0.16, 0]} s={[0.6, 0.32, 0.5]} m={mats.dark} />
        <B p={[0, 0.33, -0.1]} s={[0.44, 0.03, 0.1]} m={mats.steel} />
        <mesh ref={receipt} position={[0, 0.32, -0.3]} rotation-x={-Math.PI / 2} scale={[1, 1, 0.005]}>
          <planeGeometry args={[0.4, 1.8]} />
          <meshStandardMaterial color="#f7f6f1" roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <Agent p={[-nx * 1.1, 0, 0]} mats={mats} r={desk.facing} />
    </DeskBody>
  )
}
