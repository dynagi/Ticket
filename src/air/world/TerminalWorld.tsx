// The concourse: the building, its light, the people in it, and the six counters the journey runs
// through. Everything the visitor walks past is here; what each counter does is in counters.tsx.

import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MeshReflectorMaterial } from '@react-three/drei'
import * as THREE from 'three'
import { clock, flightsOn } from '../data/flights'
import { useAir } from '../store'
import { AirBridge, Airfield, Airliner, APRON_FROM, STANDS, STAND_Z, doorAt, shapeOf } from './airfield'
import { BaggageCounter, CouponsCounter, FoodCounter, PaymentCounter, TicketCounter } from './counters'
import { GateEnd } from './gate'
import Merged from '../../scene/Merged'
import { useBudget } from './budget'
import { useWaves } from './staged'
import { useAirMats, type AirMats } from './mats'
import { B, C, Reveal, span, Words } from './parts'
import { DuskSky, Skyline, SkyLight } from './sky'
import { APRON_TO } from './airfield'
import { clearLane, CROWD_RUN, DESKS, HALL, obstacles } from './terminal'
import Walker from './Walker'

/** The shell: floor, side walls, the glazed front and back, and the ribbed roof over it all. */
function Shell({ mats, polished }: { mats: AirMats; polished: boolean }) {
  const length = HALL.front - HALL.back
  const mid = (HALL.front + HALL.back) / 2
  const ribs = useMemo(() => span(Math.round(length / 6), HALL.back + 3, HALL.front - 3), [length])
  return (
    <group>
      {/* The floor. On a desktop it is polished enough to hold the hall upside down in it. */}
      {polished ? (
        <mesh position={[0, 0, mid]} rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[HALL.half * 2, length]} />
          <MeshReflectorMaterial
            map={mats.floor.map}
            mirror={0.34}
            // A reflection costs a second pass over the hall every frame, so it is kept small and
            // softened cheaply: at this scale nobody can tell it from the wide blur it replaces.
            blur={[128, 40]}
            resolution={512}
            mixBlur={1.1}
            mixStrength={2.2}
            depthScale={0.9}
            minDepthThreshold={0.3}
            maxDepthThreshold={1.3}
            roughness={0.5}
            metalness={0.22}
          />
        </mesh>
      ) : (
        <mesh position={[0, 0, mid]} rotation-x={-Math.PI / 2} material={mats.floor} receiveShadow>
          <planeGeometry args={[HALL.half * 2, length]} />
        </mesh>
      )}
      {/* Side walls, glazed above head height so the daylight comes in. */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <B p={[s * HALL.half, 2.2, mid]} s={[0.3, 4.4, length]} m={mats.wall} />
          <mesh position={[s * HALL.half, 7.6, mid]} rotation-y={Math.PI / 2} material={mats.glass}>
            <planeGeometry args={[length, 6.4]} />
          </mesh>
          {ribs.map((z) => <C key={z} p={[s * (HALL.half - 0.2), 5.6, z]} r={0.16} h={11.2} m={mats.rib} />)}
          {/* A cove of warm light where the wall meets the glazing, the length of the hall. */}
          <B p={[s * (HALL.half - 0.45), 4.5, mid]} s={[0.5, 0.26, length - 4]} m={mats.glow} />
          <B p={[s * (HALL.half - 0.5), 4.2, mid]} s={[0.7, 0.12, length - 4]} m={mats.brass} />
          {/* A brass handrail along the wall, at the height of a hand. */}
          <mesh position={[s * (HALL.half - 0.7), 1.05, mid]} rotation-x={Math.PI / 2} material={mats.brass}>
            <cylinderGeometry args={[0.05, 0.05, length - 6, 10]} />
          </mesh>
        </group>
      ))}
      {/* The roof: a shallow vault on steel ribs. */}
      <mesh position={[0, HALL.roof, mid]} rotation-x={Math.PI / 2} material={mats.roof}>
        <planeGeometry args={[HALL.half * 2, length]} />
      </mesh>
      {ribs.map((z) => (
        <mesh key={z} position={[0, HALL.roof - 0.3, z]} rotation-z={Math.PI / 2} material={mats.rib}>
          <cylinderGeometry args={[0.22, 0.22, HALL.half * 2, 10]} />
        </mesh>
      ))}
      {/* Rooflights down the middle, which is where most of the light comes from. */}
      {span(8, HALL.back + 8, HALL.front - 8).map((z) => (
        <group key={z}>
          <mesh position={[0, HALL.roof - 0.05, z]} rotation-x={Math.PI / 2}>
            <planeGeometry args={[7, 5]} />
            <meshStandardMaterial color="#ffffff" emissive="#f6e6ff" emissiveIntensity={0.55} />
          </mesh>
        </group>
      ))}
      {/* The entrance, with its doors, at the near end. */}
      <B p={[0, 2.2, HALL.front]} s={[HALL.half * 2, 4.4, 0.3]} m={mats.wall} />
      <mesh position={[0, 7.6, HALL.front]} material={mats.glass}><planeGeometry args={[HALL.half * 2, 6.4]} /></mesh>
      {[-4.2, 4.2].map((x) => (
        <mesh key={x} position={[x, 1.4, HALL.front - 0.16]} material={mats.glass}><planeGeometry args={[3.4, 2.8]} /></mesh>
      ))}
      <Words text="DEPARTURES" p={[0, 3.6, HALL.front - 0.2]} height={0.6} r={Math.PI} color="#4FA8FF" glow={1.3} />
      {/* The glazed wall at the gate end, onto the apron. */}
      <B p={[0, 0.5, HALL.back]} s={[HALL.half * 2, 1, 0.3]} m={mats.wall} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 8.2, 5, HALL.back]} material={mats.glass}>
          <planeGeometry args={[HALL.half - 4.4, 9] } />
        </mesh>
      ))}
      <mesh position={[0, 6.5, HALL.back]} material={mats.glass}><planeGeometry args={[7, 6]} /></mesh>
      {span(9, -HALL.half + 1, HALL.half - 1).map((x) => (
        <C key={x} p={[x, 5, HALL.back]} r={0.1} h={10} m={mats.steel} />
      ))}
    </group>
  )
}

/** Brass rings of light hung down the middle of the hall, over the walkway. */
function Rings({ mats }: { mats: AirMats }) {
  const { rings, lite } = useBudget()
  return (
    <Merged key={`${rings}-${lite}`}>
      {span(rings, HALL.back + 16, HALL.front - 12).map((z) => (
        <group key={z} position={[0, 0, z]}>
          <C p={[0, HALL.roof - 1.4, 0]} r={0.035} h={2.8} m={mats.brass} />
          <mesh position={[0, HALL.roof - 2.9, 0]} rotation-x={Math.PI / 2} material={mats.brass}>
            <torusGeometry args={[2.6, 0.1, 10, 48]} />
          </mesh>
          <mesh position={[0, HALL.roof - 3.0, 0]} rotation-x={Math.PI / 2} material={mats.glow}>
            <torusGeometry args={[2.6, 0.055, 8, 48]} />
          </mesh>
          <mesh position={[0, HALL.roof - 3.5, 0]} rotation-x={Math.PI / 2} material={mats.brass}>
            <torusGeometry args={[1.5, 0.07, 10, 36]} />
          </mesh>
          <mesh position={[0, HALL.roof - 3.6, 0]} rotation-x={Math.PI / 2} material={mats.glow}>
            <torusGeometry args={[1.5, 0.04, 8, 36]} />
          </mesh>
        </group>
      ))}
    </Merged>
  )
}

/** The planters either side of the walkway: something green, and something to walk around. */
function Planters({ mats }: { mats: AirMats }) {
  const { lite } = useBudget()
  // Eight fronds a palm reads as a palm; four still does, at half the cost, and there are a dozen.
  const fronds = lite ? 4 : 8
  const boxes = useMemo(() => obstacles().filter((b) => Math.abs(b.halfX - 1.4) < 0.01), [])
  return (
    <Merged key={fronds}>
      {boxes.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]}>
          <B p={[0, 0.3, 0]} s={[2.8, 0.6, 2.8]} m={mats.stone} />
          <B p={[0, 0.62, 0]} s={[2.5, 0.1, 2.5]} m={mats.soil} />
          {/* A brass band round the stone, and a palm standing out of it. */}
          <mesh position={[0, 0.56, 0]} rotation-x={Math.PI / 2} material={mats.brass}>
            <torusGeometry args={[1.42, 0.05, 8, 24]} />
          </mesh>
          <C p={[0, 1.9, 0]} r={0.12} h={2.6} r2={0.16} m={mats.wood} />
          {span(fronds + 1, 0, Math.PI * 2).slice(0, fronds).map((a, k) => (
            <group key={a} rotation-y={a} position={[0, 3.1, 0]}>
              <mesh position={[0.95, k % 2 ? 0.2 : -0.05, 0]} rotation-z={k % 2 ? -0.5 : -0.95} material={mats.leaf} castShadow>
                <boxGeometry args={[2.1, 0.05, 0.52]} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 3.2, 0]} material={mats.leaf}>
            <sphereGeometry args={[0.3, 10, 8]} />
          </mesh>
        </group>
      ))}
    </Merged>
  )
}

/** The departures board inside the entrance: every flight on the route, as the hall sees it. */
function Board({ mats }: { mats: AirMats }) {
  const from = useAir((s) => s.from)
  const to = useAir((s) => s.to)
  const day = useAir((s) => s.day)
  const chosen = useAir((s) => s.flight?.id ?? null)
  const rows = useMemo(() => (from && to && day ? flightsOn(from, to, day).slice(0, 7) : []), [from, to, day])
  return (
    <group position={[0, 6.4, HALL.front - 0.6]} rotation-y={Math.PI}>
      <B p={[0, 0, 0]} s={[13, 4.4, 0.2]} m={mats.board} />
      <Words text="DEPARTURES" p={[-5.2, 1.75, 0.12]} height={0.42} color="#ffd27a" glow={1.4} />
      {rows.length === 0 && <Words text="Choose a route at the ticket desk" p={[0, 0, 0.12]} height={0.4} color="#7f8da3" glow={0.6} />}
      {rows.map((f, i) => {
        const y = 1.05 - i * 0.56
        const live = f.id === chosen
        return (
          <group key={f.id} position={[0, y, 0.12]}>
            <Words text={clock(f.departs)} p={[-5.5, 0, 0]} height={0.36} color={live ? '#3EE6D2' : '#e8eef7'} glow={live ? 1.5 : 0.9} />
            <Words text={f.to.city.toUpperCase()} p={[-2.6, 0, 0]} height={0.34} color={live ? '#3EE6D2' : '#e8eef7'} glow={live ? 1.5 : 0.9} />
            <Words text={f.number} p={[1.6, 0, 0]} height={0.3} color="#9fb0c8" glow={0.8} />
            <Words text={live ? 'CHOSEN' : `GATE ${f.gate}`} p={[4.4, 0, 0]} height={0.3} color={live ? '#3EE6D2' : '#ffd27a'} glow={1.1} />
          </group>
        )
      })}
    </group>
  )
}

/** Other travellers, crossing the hall with their bags. */
function Crowd({ mats, still }: { mats: AirMats; still: boolean }) {
  const group = useRef<THREE.Group>(null)
  const { crowd } = useBudget()
  const folk = useMemo(() => {
    // Each traveller is given a lane that runs clear from end to end, so nobody walks through a
    // planter or out of the back of a desk.
    const boxes = obstacles()
    return Array.from({ length: crowd }, (_, i) => {
      const want = (i % 2 ? 1 : -1) * (2.4 + ((i * 37) % 9) * 0.3)
      return {
        lane: clearLane(want, boxes) ?? 0,
        from: CROWD_RUN.from - ((i * 53) % 90),
        speed: 1.1 + ((i * 29) % 7) * 0.12,
        tint: ['#4b5a74', '#6a4b52', '#3f5a4b', '#5b4b6a', '#7a6a4b'][i % 5],
      }
    })
  }, [crowd])
  useFrame(({ clock: c }) => {
    if (!group.current || still) return
    group.current.children.forEach((person, i) => {
      const f = folk[i]
      const run = CROWD_RUN.from - CROWD_RUN.to
      const z = CROWD_RUN.from - (((CROWD_RUN.from - f.from) + c.elapsedTime * f.speed) % run)
      person.position.z = z
      // A walk, rather than a slide: the body rocks a little with each pace.
      person.rotation.z = Math.sin(c.elapsedTime * f.speed * 3.4 + i) * 0.035
      person.position.y = Math.abs(Math.sin(c.elapsedTime * f.speed * 3.4 + i)) * 0.03
    })
  })
  return (
    <group ref={group}>
      {folk.map((f, i) => (
        <group key={i} position={[f.lane, 0, f.from]} rotation-y={Math.PI}>
          <mesh position={[0, 0.62, 0]} castShadow>
            <capsuleGeometry args={[0.2, 0.7, 4, 10]} />
            <meshStandardMaterial color={f.tint} roughness={0.95} />
          </mesh>
          <mesh position={[0, 1.42, 0]} material={mats.skin} castShadow>
            <sphereGeometry args={[0.145, 12, 10]} />
          </mesh>
          {/* A case, wheeled along beside them. */}
          <B p={[0.34, 0.34, 0.1]} s={[0.3, 0.52, 0.2]} m={mats.bag} />
          <C p={[0.34, 0.68, 0.1]} r={0.02} h={0.3} m={mats.dark} />
        </group>
      ))}
    </group>
  )
}

/** Aircraft parked along the pier, one of them the visitor's. */
function Stands({ mats }: { mats: AirMats }) {
  const flight = useAir((s) => s.flight)
  const { stands, lite } = useBudget()
  const liveries = [
    { paint: '#1b6f8c', trim: '#3EE6D2' },
    { paint: '#2f3a63', trim: '#9B7BFF' },
    { paint: '#c2681f', trim: '#FFB547' },
    { paint: '#8d2f52', trim: '#ff9ec4' },
    { paint: '#1b6f8c', trim: '#3EE6D2' },
    { paint: '#2f3a63', trim: '#9B7BFF' },
  ]
  return (
    <Merged key={`${flight?.id ?? 'none'}-${flight?.stand ?? 0}-${stands}-${lite}`}>
      {STANDS.map((x, i) => {
        const mine = flight?.stand === i + 1
        // On a thrifty machine only the nearest few stands are built, and always the visitor's.
        if (!mine && i >= stands) return null
        const livery = mine ? { paint: flight.airline.paint, trim: flight.airline.trim } : liveries[i]
        const wide = mine ? flight.cabin === 'wide' : i % 2 === 0
        const shape = shapeOf(wide)
        const door = doorAt(i + 1, wide)
        return (
          <group key={x}>
            {/* Only the visitor's own aircraft is built in full; the rest are shapes on the apron. */}
            <Airliner p={[x, 0, STAND_Z]} paint={livery.paint} trim={livery.trim} mats={mats} wide={wide} far={!mine} name={mine ? flight.airline.name : undefined} code={mine ? flight.airline.code : undefined} />
            {/* A bridge at the visitor's stand and its neighbours; past that the pier is only shapes. */}
            {(mine || (!lite && i < 2)) && <AirBridge p={[door.x + 2.9, 0, APRON_FROM - 2]} reach={APRON_FROM - 2 - door.z} sill={door.sill} mats={mats} />}
            <Words text={`${i + 1}`} p={[x, shape.floor + shape.radius * 1.6 + 2, STAND_Z + shape.length / 2 + 3]} height={2.2} color={mine ? '#3EE6D2' : '#ffd27a'} glow={1.4} />
          </group>
        )
      })}
    </Merged>
  )
}

/** Where the hall's three real lights hang: the near end, the middle and the gate end. */
const HALL_LIGHTS = [HALL.front - 22, (HALL.front + HALL.back) / 2, HALL.back + 22]

/** The whole terminal, as one world. */
export default function TerminalWorld({ still, desktop }: { still: boolean; desktop: boolean }) {
  const mats = useAirMats()
  const { shadow, env, polish } = useBudget()
  // The hall arrives first and the rest follows, a wave a frame, so the tab never stops answering.
  const built = useWaves(4, still)
  const counters = { ticket: TicketCounter, baggage: BaggageCounter, food: FoodCounter, coupons: CouponsCounter, payment: PaymentCounter }
  return (
    <Reveal built={built > 3}>
      {env && <SkyLight />}
      <DuskSky />
      <Skyline z={APRON_TO - 300} mats={mats} />
      {/*
        The hall's lights are few and fixed. three.js writes the number of lights into every
        shader, so each extra light makes every material slower to draw and, on Windows, far slower
        to compile — fifty of them froze the page. Everything else that seems to shine (the
        rooflights, the chandeliers, the map pins, the signs) is a glowing surface, which is free,
        and nothing here is ever added, removed or hidden, so no shader is ever compiled twice.
      */}
      <hemisphereLight args={['#c9dbf5', '#6a5842', 1.05]} />
      {HALL_LIGHTS.map((z) => (
        <pointLight key={z} position={[0, HALL.roof - 1.6, z]} color="#ffe6c4" intensity={70} distance={40} decay={1.6} />
      ))}
      {/* The evening sun, low and off to one side, coming in over the apron. */}
      <directionalLight
        position={[-120, 44, -190]}
        intensity={2.6}
        color="#ffcf92"
        castShadow={desktop && shadow > 0}
        shadow-mapSize={[shadow || 512, shadow || 512]}
        shadow-bias={-0.0006}
        shadow-camera-left={-70}
        shadow-camera-right={70}
        shadow-camera-top={70}
        shadow-camera-bottom={-70}
        shadow-camera-far={420}
      />
      {/* Fill from the entrance end, so the near half of the hall is not a silhouette. */}
      <directionalLight position={[40, 36, 120]} intensity={0.6} color="#cfe0ff" />
      {/* Wave 1: the hall itself, and the visitor in it. */}
      <Shell mats={mats} polished={polish && desktop && !still} />
      <Walker still={still} mats={mats} />
      {/* Wave 2: the counters you came for, and the board above them. */}
      {built > 1 && (
        <>
          <Board mats={mats} />
          {DESKS.map((desk) => {
            const Counter = counters[desk.step as keyof typeof counters]
            return Counter ? <Counter key={desk.step} desk={desk} mats={mats} /> : null
          })}
          <GateEnd mats={mats} />
        </>
      )}
      {/* Wave 3: the apron through the glass, which is only ever scenery. */}
      {built > 2 && (
        <>
          <Airfield mats={mats} />
          <Stands mats={mats} />
        </>
      )}
      {/* Wave 4: the furnishing. Nothing here is in anybody's way. */}
      {built > 3 && (
        <>
          <Rings mats={mats} />
          <Planters mats={mats} />
          <Crowd mats={mats} still={still} />
        </>
      )}
    </Reveal>
  )
}
