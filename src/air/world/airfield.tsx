// What there is to see out of the terminal's windows: apron, stands, the runway beyond, and an
// aircraft at each stand. Seen through glass, so it is built for the look of it, not for detail.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { fuselageGeometry, wingGeometry } from './aero'
import { APRON_FROM, APRON_TO, STANDS, STAND_Z, shapeOf } from './apron'
import Merged from '../../scene/Merged'
import type { AirMats } from './mats'
import { B, C, span, Words, type Vec3 } from './parts'

export { APRON_FROM, APRON_TO, STANDS, STAND_Z, SHAPES, shapeOf, doorAt, stepsFor } from './apron'

/** Many small flat panes — windows, door outlines — as one geometry, so a row of a hundred is one draw. */
function panesGeometry(list: { p: Vec3; ry: number; rx?: number; w: number; h: number }[]) {
  const parts = list.map(({ p, ry, rx = 0, w, h }) => {
    const g = new THREE.PlaneGeometry(w, h)
    g.rotateX(rx)
    g.rotateY(ry)
    g.translate(p[0], p[1], p[2])
    return g
  })
  const merged = parts.length ? mergeGeometries(parts) : new THREE.BufferGeometry()
  parts.forEach((g) => g.dispose())
  return merged
}

/**
 * An airliner at true size, nose pointing at the terminal, in an airline's colours. `wide` is a
 * Boeing 747-200 — 70.6 m long, 59.6 m across, the upper deck's hump behind the flight deck, four
 * engines and a fin six storeys up; otherwise an A320-sized single-aisle.
 *
 * `far` builds only its shape — body, wings, engines, tail — for the ones parked down the pier,
 * which are scenery behind glass a hundred metres off: all the rivets of a close one cost a
 * hundred draw calls each and not a pixel of difference at that range.
 */
export function Airliner({ p, paint, trim, mats, r = 0, wide = false, far = false, name, code }: { p: Vec3; paint: string; trim: string; mats: AirMats; r?: number; wide?: boolean; far?: boolean; name?: string; code?: string }) {
  // The close one is painted the way an airliner is: a deep gloss coat over the colour, so the
  // sky slides along the fuselage as you move. The ones down the pier make do with plain paint.
  const body = useMemo(
    () =>
      far
        ? new THREE.MeshStandardMaterial({ color: '#f3f5f8', roughness: 0.22, metalness: 0.45 })
        : new THREE.MeshPhysicalMaterial({ color: '#f5f7fa', roughness: 0.3, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06 }),
    [far],
  )
  const belly = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c8ccd4', roughness: 0.35, metalness: 0.35 }), [])
  const tail = useMemo(
    () =>
      far
        ? new THREE.MeshStandardMaterial({ color: paint, roughness: 0.3, metalness: 0.25 })
        : new THREE.MeshPhysicalMaterial({ color: paint, roughness: 0.32, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08 }),
    [paint, far],
  )
  const stripe = useMemo(() => new THREE.MeshStandardMaterial({ color: trim, roughness: 0.35, emissive: trim, emissiveIntensity: 0.3 }), [trim])
  const pane = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0d1420', roughness: 0.1, metalness: 0.5, emissive: '#ffe6b0', emissiveIntensity: 0.55, side: THREE.DoubleSide }), [])
  const seam = useMemo(() => new THREE.MeshStandardMaterial({ color: '#aab0ba', roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }), [])
  useEffect(() => () => [belly, pane, seam].forEach((m) => m.dispose()), [belly, pane, seam])
  useEffect(() => () => body.dispose(), [body])
  useEffect(() => () => tail.dispose(), [tail])
  useEffect(() => () => stripe.dispose(), [stripe])

  const s = shapeOf(wide)
  const L = s.length
  const R = s.radius
  const HALF = s.halfSpan
  const FLOOR = s.floor
  // The nacelle's own scale: every engine part below is sized off it.
  const E = s.nacelle / 0.62
  // The upper deck: an ellipsoid set into the top of the forward fuselage, its front sloping down
  // into the nose the way a 747's does.
  const HUMP = { z: L * 0.27, y: R * 0.45, rx: R * 0.62, ry: R * 0.95, rz: L * 0.2 }

  const shell = useMemo(() => fuselageGeometry(L, R, 40, s.nose.length, s.nose.round), [L, R, s])
  const wing = useMemo(() => wingGeometry(HALF, s.wing.root, s.wing.tip, s.wing.sweep, wide ? 0.55 : 0.34), [HALF, s, wide])
  const stabiliser = useMemo(() => wingGeometry(s.tailplane.half, s.tailplane.root, s.tailplane.tip, s.tailplane.sweep, wide ? 0.32 : 0.22), [s])
  const finPlan = useMemo(() => wingGeometry(s.fin.height, s.fin.root, s.fin.tip, s.fin.sweep, wide ? 0.4 : 0.26), [s, wide])
  const winglet = useMemo(() => wingGeometry(R * 1.5, R * 1.1, R * 0.45, R * 0.9, 0.16), [R])

  // Cabin windows at their real pitch, half a metre apart, and the doors between them; the upper
  // deck's own short row and the flight deck's glazing. One geometry each.
  const glazing = useMemo(() => {
    if (far) return null
    const list: { p: Vec3; ry: number; rx?: number; w: number; h: number }[] = []
    const doors = wide ? [0.155, 0.31, 0.5, 0.68, 0.83].map((f) => L / 2 - L * f) : [L / 2 - s.door, -L * 0.36]
    const pitch = 0.51
    for (let z = -L * 0.33; z <= L / 2 - L * 0.16; z += pitch) {
      if (doors.some((d) => Math.abs(z - d) < 1.1)) continue
      for (const side of [-1, 1]) list.push({ p: [side * (R * 0.955 + 0.02), R * 0.3, z], ry: (side * Math.PI) / 2, w: 0.24, h: 0.36 })
    }
    if (s.hump) {
      for (let z = HUMP.z - HUMP.rz * 0.55; z <= HUMP.z + HUMP.rz * 0.45; z += 0.75) {
        const y = HUMP.y + HUMP.ry * 0.5
        const k = 1 - 0.25 - ((z - HUMP.z) / HUMP.rz) ** 2
        if (k <= 0) continue
        const x = HUMP.rx * Math.sqrt(k) + 0.03
        for (const side of [-1, 1]) list.push({ p: [side * x, y, z], ry: (side * Math.PI) / 2, w: 0.24, h: 0.34 })
      }
    }
    const doorList = doors.flatMap((z) => [-1, 1].map((side) => ({ p: [side * (R + 0.02), R * 0.12, z] as Vec3, ry: (side * Math.PI) / 2, w: 1.05, h: 1.9 })))
    // The flight deck: on the hump's sloping front for the jumbo, on the nose for the single-aisle.
    const deckZ = s.hump ? HUMP.z + HUMP.rz * 0.83 : L * 0.4
    const deckY = s.hump ? HUMP.y + HUMP.ry * 0.5 : R * 0.46
    const deckX = s.hump ? HUMP.rx * 0.42 : R * 0.62
    const deck = [-1, 1].map((side) => ({ p: [side * deckX, deckY, deckZ] as Vec3, ry: side * 0.9, rx: -0.35, w: wide ? 1.4 : 1.1, h: wide ? 0.5 : 0.42 }))
    return { windows: panesGeometry(list), doors: panesGeometry(doorList), deck: panesGeometry(deck) }
  }, [far, wide, L, R, s, HUMP.z, HUMP.rz, HUMP.y, HUMP.ry, HUMP.rx])
  useEffect(() => () => {
    if (glazing) Object.values(glazing).forEach((g) => g.dispose())
  }, [glazing])
  useEffect(() => () => [shell, wing, stabiliser, finPlan, winglet].forEach((g) => g.dispose()), [shell, wing, stabiliser, finPlan, winglet])

  // The aircraft's lights are bulbs — glowing spheres — not lights. A real light per bulb would
  // go into every shader in the scene, and a strobe made of lights would change their number, and
  // so recompile every shader, every time it flashed.
  const red = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ff3b30' }), [])
  const green = useMemo(() => new THREE.MeshBasicMaterial({ color: '#35d06a' }), [])
  const white = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffffff' }), [])
  useEffect(() => () => [red, green, white].forEach((m) => m.dispose()), [red, green, white])
  const beacon = useRef<THREE.Mesh>(null)
  const strobe = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (beacon.current) beacon.current.visible = Math.sin(t * 3) > 0.8
    // Wingtip strobes: two quick flashes, then a pause, as they really go.
    if (strobe.current) {
      const beat = t % 1.6
      const on = beat < 0.06 || (beat > 0.2 && beat < 0.26)
      strobe.current.visible = on
    }
  })

  const WZ = s.wing.z
  const WY = FLOOR - R * 0.55
  // Where the wing's leading edge is, a distance x out along it, in the wing's own frame.
  const leading = (x: number) => s.wing.root / 2 - (s.wing.sweep * x) / HALF
  const gearZ = WZ - s.wing.root * 0.18
  const mains = wide ? [-5.6, -1.9, 1.9, 5.6] : [-R * 1.6, R * 1.6]

  return (
    <group position={p} rotation-y={r}>
      {/* Fuselage: a lathed shell, nose at +z. */}
      <group position={[0, FLOOR, 0]}>
        <mesh geometry={shell} material={body} castShadow={!far} />
        {/* The belly, a shade darker, so the body is not one flat white. */}
        <mesh rotation-x={Math.PI / 2} position={[0, -R * 0.52, -L * 0.02]} material={belly}>
          <cylinderGeometry args={[R * 0.86, R * 0.86, L * 0.56, 28, 1, true, 0, Math.PI]} />
        </mesh>
        {/* The upper deck. */}
        {s.hump && (
          <mesh position={[0, HUMP.y, HUMP.z]} scale={[HUMP.rx, HUMP.ry, HUMP.rz]} material={body} castShadow={!far}>
            <sphereGeometry args={[1, 28, 18]} />
          </mesh>
        )}
        {/* Cheatline along the windows, and a thinner trim line under it. */}
        <mesh rotation-x={Math.PI / 2} position={[0, R * 0.3, -L * 0.03]} material={stripe}>
          <cylinderGeometry args={[R + 0.015, R + 0.015, L * 0.62, 30, 1, true, Math.PI * 0.08, Math.PI * 0.84]} />
        </mesh>
        <mesh rotation-x={Math.PI / 2} position={[0, -R * 0.1, -L * 0.03]} material={tail}>
          <cylinderGeometry args={[R + 0.012, R + 0.012, L * 0.6, 30, 1, true, Math.PI * 0.2, Math.PI * 0.6]} />
        </mesh>
        {glazing && (
          <>
            <mesh geometry={glazing.windows} material={pane} />
            <mesh geometry={glazing.doors} material={seam} />
            <mesh geometry={glazing.deck} material={mats.dark} />
          </>
        )}
      </group>

      {/* The wing-root fairing: the long blister under the belly where the wings meet the body,
          and the gear lives. Without it an airliner looks like a tube with planks through it. */}
      <mesh position={[0, FLOOR - R * 0.72, WZ]} rotation-x={Math.PI / 2} scale={[1, 1, 0.62]} material={belly}>
        <cylinderGeometry args={[R * 1.15, R * 1.15, s.wing.root * 1.5, 24]} />
      </mesh>

      {/* The APU exhaust at the tail. The nose is the lathe's own: round, as a radome is. */}
      {!far && (
        <>
          <mesh position={[0, FLOOR + R * 0.2, -L * 0.5]} rotation-x={-Math.PI / 2} material={mats.dark}>
            <coneGeometry args={[R * 0.12, R * 0.4, 12, 1, true]} />
          </mesh>
        </>
      )}
      <mesh position={[0, FLOOR + R * 0.72, -L * 0.36]} material={tail}>
        <boxGeometry args={[wide ? 0.5 : 0.24, R * 0.5, s.fin.root * 0.9]} />
      </mesh>

      {/* Wings: swept, with a little dihedral; the single-aisle has a winglet at each tip. */}
      {[-1, 1].map((side) => (
        <group key={side} position={[0, WY, WZ]} rotation-z={side * 0.06} scale={[side, 1, 1]}>
          <mesh geometry={wing} material={body} castShadow={!far} />
          {s.winglets && (
            <group position={[HALF - 0.12, 0.08, leading(HALF) - s.wing.tip / 2]} rotation-z={-1.22}>
              <mesh geometry={winglet} material={tail} />
            </group>
          )}
          {/* Engines, slung forward of the wing on pylons: two a side on the jumbo. */}
          {s.engines.map((f) => {
            const x = HALF * f
            return (
              <group key={f} position={[x, -E * 0.82, leading(x) + E * 1.0]}>
                <mesh position={[0, E * 0.5, -E * 0.7]} material={body}>
                  <boxGeometry args={[0.36 * (E / 1.6), E * 0.8, E * 1.7]} />
                </mesh>
                <mesh rotation-x={Math.PI / 2} material={tail}>
                  <cylinderGeometry args={[E * 0.62, E * 0.54, E * 2.3, 22, 1, true]} />
                </mesh>
                <mesh position={[0, 0, E * 1.02]} rotation-x={-Math.PI / 2} material={mats.dark}>
                  <cylinderGeometry args={[E * 0.56, E * 0.5, 0.1, 22]} />
                </mesh>
                {!far && (
                  <>
                    <mesh position={[0, 0, E * 1.16]} rotation-x={Math.PI / 2} material={stripe}>
                      <torusGeometry args={[E * 0.6, E * 0.07, 10, 24]} />
                    </mesh>
                    <mesh position={[0, 0, E * 0.96]} material={mats.steel}>
                      <coneGeometry args={[E * 0.16, E * 0.5, 14]} />
                    </mesh>
                    <mesh position={[0, 0, -E * 1.25]} rotation-x={Math.PI / 2} material={mats.dark}>
                      <cylinderGeometry args={[E * 0.4, E * 0.3, E * 0.6, 18, 1, true]} />
                    </mesh>
                  </>
                )}
              </group>
            )
          })}
          {/* Navigation light: red to port, green to starboard. */}
          {!far && (
            <mesh position={[HALF, 0.3, leading(HALF) - s.wing.tip * 0.3]} material={side < 0 ? red : green}>
              <sphereGeometry args={[0.18, 10, 8]} />
            </mesh>
          )}
        </group>
      ))}

      {/* Tailplane and fin, both swept like the wings. */}
      {[-1, 1].map((side) => (
        <group key={`t${side}`} position={[0, FLOOR + R * 0.32, -L * 0.42]} rotation-z={side * 0.12} scale={[side, 1, 1]}>
          <mesh geometry={stabiliser} material={body} />
        </group>
      ))}
      <group position={[0, FLOOR + R * 0.7, -L * 0.385]} rotation-z={Math.PI / 2}>
        <mesh geometry={finPlan} material={tail} castShadow={!far} />
      </group>

      {/* The airline's name along both sides above the windows, and its code up the fin: on the
          close one only, where it can be read. Port reads nose to tail, starboard tail to nose —
          as painted on a real aircraft, each side reading from the front. */}
      {!far && name && [-1, 1].map((side) => {
        const y = R * 0.6
        return (
          <Words
            key={`n${side}`}
            text={name.toUpperCase()}
            p={[side * (Math.sqrt(R * R - y * y) + 0.03), FLOOR + y, L * 0.08]}
            r={(side * Math.PI) / 2}
            height={wide ? 1.15 : 0.7}
            color={paint}
          />
        )
      })}
      {!far && code && [-1, 1].map((side) => {
        const f = 0.5
        const z = -L * 0.385 + s.fin.root / 2 - s.fin.sweep * f - (s.fin.root + (s.fin.tip - s.fin.root) * f) / 2
        return (
          <Words key={`c${side}`} text={code} p={[side * (wide ? 0.3 : 0.2), FLOOR + R * 0.7 + s.fin.height * f, z]} r={(side * Math.PI) / 2} height={s.fin.height * 0.3} color={trim} glow={0.6} />
        )
      })}

      {/* Flap-track fairings: the canoes under the trailing edge that every airliner wing has. */}
      {!far && [-1, 1].map((side) => (
        <group key={`f${side}`} position={[0, WY, WZ]} rotation-z={side * 0.06} scale={[side, 1, 1]}>
          {(wide ? [0.16, 0.3, 0.46, 0.62, 0.78] : [0.22, 0.42, 0.62]).map((f) => {
            const x = HALF * f
            const chord = s.wing.root + (s.wing.tip - s.wing.root) * f
            const trailing = leading(x) - chord
            return (
              <mesh key={f} position={[x, -0.25, trailing + chord * 0.15]} rotation-x={Math.PI / 2} scale={[1, 1, 0.8]} material={belly}>
                <capsuleGeometry args={[wide ? 0.34 : 0.22, chord * 0.5, 4, 10]} />
              </mesh>
            )
          })}
        </group>
      ))}

      {/* Gear: a nose leg, and the main bogies — four on the jumbo, two body and two wing. */}
      {!far && (
        <group>
          <C p={[0, FLOOR / 2 - 0.2, L / 2 - (wide ? 8 : 5)]} r={0.16} h={FLOOR - 1} m={mats.steel} />
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.4, 0.5, L / 2 - (wide ? 8 : 5)]} rotation-z={Math.PI / 2} material={mats.rubber}>
              <cylinderGeometry args={[0.5, 0.5, 0.32, 16]} />
            </mesh>
          ))}
          {mains.map((x, i) => (
            <group key={`m${x}`} position={[x, 0, gearZ - (wide && Math.abs(x) < 3 ? 2.2 : 0) + i * 0]}>
              <C p={[0, FLOOR / 2 - 0.3, 0]} r={0.22} h={FLOOR - 1.2} m={mats.steel} />
              {(wide ? [-0.7, 0.7] : [0]).flatMap((dz) => [-0.45, 0.45].map((dx) => (
                <mesh key={`${dz}${dx}`} position={[wide ? dx : dx * 0.9, 0.62, wide ? dz : 0]} rotation-z={Math.PI / 2} material={mats.rubber}>
                  <cylinderGeometry args={[0.62, 0.62, 0.4, 16]} />
                </mesh>
              )))}
            </group>
          ))}
        </group>
      )}

      {!far && (
        <mesh ref={beacon} position={[0, FLOOR + R + (s.hump ? 0.1 : 0.3), -L * 0.05]} material={red}>
          <sphereGeometry args={[0.2, 10, 8]} />
        </mesh>
      )}
      {!far && (
        <group ref={strobe}>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * HALF, WY + HALF * 0.06 + 0.3, WZ + leading(HALF) - s.wing.tip]} material={white}>
              <sphereGeometry args={[0.2, 10, 8]} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  )
}

/**
 * The air bridge from the terminal out to an aircraft's first door: a rotunda at `p`, by the
 * glass, and a tunnel `reach` long running out along -z, its cab at the door's height.
 */
export function AirBridge({ p, mats, reach = 14, sill = 3.4 }: { p: Vec3; mats: AirMats; reach?: number; sill?: number }) {
  const y = sill + 1.2
  return (
    <group position={p}>
      <C p={[0, y / 2, 0]} r={2.1} h={y + 1} m={mats.wall} sides={20} />
      <group position={[0, y, -reach / 2]}>
        <B p={[0, 0, 0]} s={[2.6, 2.4, reach]} m={mats.wall} />
        <mesh position={[1.32, 0.3, 0]} rotation-y={Math.PI / 2} material={mats.glass}>
          <planeGeometry args={[reach * 0.9, 1.1]} />
        </mesh>
        <mesh position={[-1.32, 0.3, 0]} rotation-y={-Math.PI / 2} material={mats.glass}>
          <planeGeometry args={[reach * 0.9, 1.1]} />
        </mesh>
      </group>
      <B p={[-1, y, -reach - 0.8]} s={[3, 2.8, 1.6]} m={mats.steel} />
      {[-1, 1].map((s) => <C key={s} p={[s * 0.9, y / 2, -reach * 0.7]} r={0.14} h={y} m={mats.steel} />)}
    </group>
  )
}

/** The apron, its markings, the grass beyond and the runway on the horizon. */
export function Airfield({ mats }: { mats: AirMats }) {
  const paint = useMemo(() => new THREE.MeshStandardMaterial({ color: '#efe08a', roughness: 0.9 }), [])
  const white = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e6e8ec', roughness: 0.9 }), [])
  const mid = (APRON_FROM + APRON_TO) / 2
  return (
    <Merged>
      <mesh position={[0, -0.02, mid]} rotation-x={-Math.PI / 2} material={mats.apron} receiveShadow>
        <planeGeometry args={[260, APRON_FROM - APRON_TO]} />
      </mesh>
      <mesh position={[0, -0.04, APRON_TO - 160]} rotation-x={-Math.PI / 2} material={mats.grass}>
        <planeGeometry args={[700, 360]} />
      </mesh>
      {/* Ground out to the horizon, so the world does not end in open sky. */}
      <mesh position={[0, -0.12, APRON_TO - 420]} rotation-x={-Math.PI / 2} material={mats.ground}>
        <planeGeometry args={[2600, 1600]} />
      </mesh>
      <mesh position={[0, -0.12, APRON_FROM + 420]} rotation-x={-Math.PI / 2} material={mats.ground}>
        <planeGeometry args={[2600, 900]} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 900, -0.12, APRON_FROM - 200]} rotation-x={-Math.PI / 2} material={mats.ground}>
          <planeGeometry args={[1200, 2200]} />
        </mesh>
      ))}
      {/* Lead-in lines to each stand, and the stop bar where a jumbo's nose wheel halts. */}
      {STANDS.map((x) => (
        <group key={x}>
          <mesh position={[x, 0.01, STAND_Z - 8]} rotation-x={-Math.PI / 2} material={paint}>
            <planeGeometry args={[0.35, 96]} />
          </mesh>
          <mesh position={[x, 0.01, STAND_Z + shapeOf(true).length / 2 - 8]} rotation-x={-Math.PI / 2} material={paint}>
            <planeGeometry args={[9, 0.45]} />
          </mesh>
        </group>
      ))}
      {/* The taxiway across the apron, and the runway beyond it. */}
      <mesh position={[0, 0, APRON_TO + 18]} rotation-x={-Math.PI / 2} material={mats.apron}>
        <planeGeometry args={[320, 24]} />
      </mesh>
      {span(26, -150, 150).map((x) => (
        <mesh key={x} position={[x, 0.012, APRON_TO + 18]} rotation-x={-Math.PI / 2} material={paint}>
          <planeGeometry args={[6, 0.3]} />
        </mesh>
      ))}
      <mesh position={[0, -0.01, APRON_TO - 58]} rotation-x={-Math.PI / 2} material={mats.apron}>
        <planeGeometry args={[560, 44]} />
      </mesh>
      {span(30, -250, 250).map((x) => (
        <mesh key={x} position={[x, 0.012, APRON_TO - 58]} rotation-x={-Math.PI / 2} material={white}>
          <planeGeometry args={[11, 0.7]} />
        </mesh>
      ))}
      {/* The control tower, away to one side. */}
      <group position={[108, 0, APRON_TO + 40]}>
        <C p={[0, 15, 0]} r={3.2} h={30} m={mats.wall} sides={18} />
        <C p={[0, 31, 0]} r={6} h={4} r2={5} m={mats.glass} sides={18} />
        <C p={[0, 33.4, 0]} r={6.4} h={0.5} m={mats.steel} sides={18} />
      </group>
      {/* Apron floodlights, behind the tails where no wing reaches. */}
      {span(4, -100, 100).map((x) => (
        <group key={x} position={[x, 0, STAND_Z - shapeOf(true).length / 2 - 12]}>
          <C p={[0, 11, 0]} r={0.3} h={22} m={mats.steel} />
          <B p={[0, 22.4, 0]} s={[4, 0.5, 1]} m={mats.dark} />
          <B p={[0, 22.1, 0]} s={[3.6, 0.12, 0.8]} m={mats.glow} />
        </group>
      ))}
    </Merged>
  )
}
