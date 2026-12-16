// What there is to see out of the terminal's windows: apron, stands, the runway beyond, and an
// aircraft at each stand. Seen through glass, so it is built for the look of it, not for detail.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { fuselageGeometry, windowLine, wingGeometry } from './aero'
import Merged from '../../scene/Merged'
import type { AirMats } from './mats'
import { B, C, span, type Vec3 } from './parts'
import { HALL } from './terminal'

/** Where the apron begins, in front of the terminal's glass wall. */
export const APRON_FROM = HALL.back - 4
export const APRON_TO = APRON_FROM - 150
/** The six stands, across the apron. */
export const STANDS = span(6, -46, 46)
export const STAND_Z = APRON_FROM - 26

export const standAt = (n: number): Vec3 => [STANDS[Math.max(0, Math.min(5, n - 1))], 0, STAND_Z]

/** An airliner, nose pointing at the terminal, in an airline's colours. */
/**
 * An airliner. `far` builds only its shape — body, wings, engines, tail — for the ones parked
 * down the pier, which are scenery behind glass a hundred metres off: all the rivets of a close
 * one cost a hundred draw calls each and not a pixel of difference at that range.
 */
export function Airliner({ p, paint, trim, mats, r = 0, wide = false, far = false }: { p: Vec3; paint: string; trim: string; mats: AirMats; r?: number; wide?: boolean; far?: boolean }) {
  const body = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f3f5f8', roughness: 0.22, metalness: 0.45 }), [])
  const belly = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c8ccd4', roughness: 0.35, metalness: 0.35 }), [])
  const tail = useMemo(() => new THREE.MeshStandardMaterial({ color: paint, roughness: 0.3, metalness: 0.25 }), [paint])
  const stripe = useMemo(() => new THREE.MeshStandardMaterial({ color: trim, roughness: 0.35, emissive: trim, emissiveIntensity: 0.3 }), [trim])
  const pane = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0d1420', roughness: 0.1, metalness: 0.5, emissive: '#ffe6b0', emissiveIntensity: 0.55 }), [])

  const L = wide ? 34 : 24
  const R = wide ? 1.95 : 1.5
  const HALF = (wide ? 31 : 23) / 2
  const FLOOR = R + 2.2

  const shell = useMemo(() => fuselageGeometry(L, R), [L, R])
  const wing = useMemo(() => wingGeometry(HALF, R * 3.4, R * 1.1, R * 3.2, 0.34), [HALF, R])
  const stabiliser = useMemo(() => wingGeometry(HALF * 0.38, R * 2.1, R * 0.8, R * 1.7, 0.22), [HALF, R])
  const finPlan = useMemo(() => wingGeometry(R * 3.4, R * 2.8, R * 1.2, R * 2.3, 0.26), [R])
  const winglet = useMemo(() => wingGeometry(R * 1.5, R * 1.1, R * 0.45, R * 0.9, 0.16), [R])
  const panes = useMemo(() => windowLine(L, R), [L, R])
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

  return (
    <group position={p} rotation-y={r}>
      {/* Fuselage: a lathed shell, nose at +z, with the tail cone lifted the way an airliner's is. */}
      <group position={[0, FLOOR, 0]}>
        <mesh geometry={shell} material={body} castShadow={!far} />
        {/* The belly, a shade darker, so the body is not one flat white. */}
        <mesh geometry={shell} scale={[0.995, 0.995, 0.995]} material={belly} />
        <mesh rotation-x={Math.PI / 2} position={[0, -R * 0.52, 0]} material={belly}>
          <cylinderGeometry args={[R * 0.86, R * 0.86, L * 0.56, 24, 1, true, 0, Math.PI]} />
        </mesh>
        {/* Cheatline along the windows, and a thinner trim line under it. */}
        <mesh rotation-x={Math.PI / 2} position={[0, R * 0.3, 0]} material={stripe}>
          <cylinderGeometry args={[R + 0.015, R + 0.015, L * 0.62, 26, 1, true, Math.PI * 0.08, Math.PI * 0.84]} />
        </mesh>
        <mesh rotation-x={Math.PI / 2} position={[0, -R * 0.1, 0]} material={tail}>
          <cylinderGeometry args={[R + 0.012, R + 0.012, L * 0.6, 26, 1, true, Math.PI * 0.2, Math.PI * 0.6]} />
        </mesh>
        {/* Cabin windows down both sides, and the flight deck at the nose. */}
        {!far && panes.map((w, i) => (
          <group key={i}>
            {[-1, 1].map((side) => (
              <mesh key={side} position={[w.x * side, w.y, w.z]} rotation-y={(side * Math.PI) / 2} material={pane}>
                <planeGeometry args={[0.3, 0.26]} />
              </mesh>
            ))}
          </group>
        ))}
        {!far && [-1, 1].map((side) => (
          <mesh key={side} position={[side * R * 0.62, R * 0.46, L * 0.4]} rotation-y={side * 0.9} material={mats.dark}>
            <planeGeometry args={[1.1, 0.42]} />
          </mesh>
        ))}
        {/* Doors, as outlines. */}
        {!far && [L * 0.33, -L * 0.3].map((z) => [-1, 1].map((side) => (
          <mesh key={`${z}${side}`} position={[side * (R + 0.02), R * 0.12, z]} rotation-y={(side * Math.PI) / 2} material={belly}>
            <planeGeometry args={[0.78, 1.5]} />
          </mesh>
        )))}
      </group>

      {/* The wing-root fairing: the long blister under the belly where the wings meet the body,
          and the gear lives. Without it an airliner looks like a tube with planks through it. */}
      <mesh position={[0, FLOOR - R * 0.78, -L * 0.02]} scale={[1, 0.62, 1]} material={belly}>
        <sphereGeometry args={[R * 1.25, 20, 12]} />
      </mesh>
      <mesh position={[0, FLOOR - R * 0.72, -L * 0.02]} rotation-x={Math.PI / 2} scale={[1, 1, 0.62]} material={belly}>
        <cylinderGeometry args={[R * 1.2, R * 1.2, L * 0.3, 20]} />
      </mesh>

      {/* The radome at the nose, the APU exhaust at the tail, and the fillet under the fin. */}
      {!far && (
        <>
          <mesh position={[0, FLOOR, L * 0.5]} rotation-x={Math.PI / 2} material={belly}>
            <sphereGeometry args={[R * 0.17, 12, 10]} />
          </mesh>
          <mesh position={[0, FLOOR + R * 0.25, -L * 0.52]} rotation-x={-Math.PI / 2} material={mats.dark}>
            <coneGeometry args={[R * 0.17, R * 0.5, 12, 1, true]} />
          </mesh>
          <mesh position={[0, FLOOR + R * 0.8, -L * 0.3]} material={tail}>
            <boxGeometry args={[0.24, R * 0.5, L * 0.18]} />
          </mesh>
        </>
      )}

      {/* Wings: swept, with a little dihedral, and a winglet turned up at each tip. */}
      {[-1, 1].map((side) => (
        <group key={side} position={[0, FLOOR - R * 0.55, -L * 0.02]} rotation-z={side * 0.055} scale={[side, 1, 1]}>
          <mesh geometry={wing} material={body} castShadow={!far} />
          <group position={[HALF - 0.12, 0.08, -R * 2.3]} rotation-z={-1.22} rotation-x={0}>
            <mesh geometry={winglet} material={tail} />
          </group>
          {/* Engine, slung forward of the wing on a pylon. */}
          <group position={[HALF * 0.42, -R * 0.62, R * 1.5]}>
            <mesh position={[0, R * 0.42, -R * 0.7]} material={body}>
              <boxGeometry args={[0.36, R * 0.9, R * 1.6]} />
            </mesh>
            <mesh rotation-x={Math.PI / 2} material={tail}>
              <cylinderGeometry args={[R * 0.62, R * 0.56, R * 2.3, 22, 1, true]} />
            </mesh>
            {!far && (
              <>
                <mesh position={[0, 0, R * 1.16]} rotation-x={Math.PI / 2} material={stripe}>
                  <torusGeometry args={[R * 0.6, R * 0.07, 10, 24]} />
                </mesh>
                <mesh position={[0, 0, R * 1.02]} rotation-x={-Math.PI / 2} material={mats.dark}>
                  <cylinderGeometry args={[R * 0.56, R * 0.5, 0.1, 22]} />
                </mesh>
                <mesh position={[0, 0, R * 0.96]} material={mats.steel}>
                  <coneGeometry args={[R * 0.16, R * 0.5, 14]} />
                </mesh>
                <mesh position={[0, 0, -R * 1.2]} rotation-x={Math.PI / 2} material={mats.dark}>
                  <cylinderGeometry args={[R * 0.4, R * 0.34, R * 0.5, 18, 1, true]} />
                </mesh>
              </>
            )}
          </group>
          {/* Navigation light: red to port, green to starboard. */}
          {!far && (
            <mesh position={[HALF, 0.3, -R * 2.6]} material={side < 0 ? red : green}>
              <sphereGeometry args={[0.14, 10, 8]} />
            </mesh>
          )}
        </group>
      ))}

      {/* Tailplane and fin, both swept like the wings. */}
      {[-1, 1].map((side) => (
        <group key={`t${side}`} position={[0, FLOOR + R * 0.5, -L * 0.4]} rotation-z={side * 0.08} scale={[side, 1, 1]}>
          <mesh geometry={stabiliser} material={body} />
        </group>
      ))}
      <group position={[0, FLOOR + R * 0.75, -L * 0.4]} rotation-z={Math.PI / 2}>
        <mesh geometry={finPlan} material={tail} castShadow={!far} />
      </group>
      <mesh position={[0, FLOOR + R * 2.6, -L * 0.42]} material={stripe}>
        <boxGeometry args={[0.28, R * 1.4, R * 0.9]} />
      </mesh>

      {/* Gear: a nose leg, and a bogie under each wing root. */}
      {!far && (
      <group>
        <C p={[0, FLOOR / 2 - 0.2, L * 0.33]} r={0.13} h={FLOOR - 1} m={mats.steel} />
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.34, 0.42, L * 0.33]} rotation-z={Math.PI / 2} material={mats.rubber}>
            <cylinderGeometry args={[0.42, 0.42, 0.26, 16]} />
          </mesh>
        ))}
        {[-1, 1].map((side) => (
          <group key={`m${side}`} position={[side * R * 1.6, 0, -L * 0.02]}>
            <C p={[0, FLOOR / 2 - 0.3, 0]} r={0.2} h={FLOOR - 1.2} m={mats.steel} />
            {[-0.7, 0.7].map((z) => (
              <mesh key={z} position={[0, 0.52, z]} rotation-z={Math.PI / 2} material={mats.rubber}>
                <cylinderGeometry args={[0.52, 0.52, 0.66, 16]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      )}

      {!far && (
        <mesh ref={beacon} position={[0, FLOOR + R + 0.3, 0]} material={red}>
          <sphereGeometry args={[0.18, 10, 8]} />
        </mesh>
      )}
      {!far && (
        <group ref={strobe}>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * HALF, FLOOR - R * 0.4, -L * 0.04]} material={white}>
              <sphereGeometry args={[0.16, 10, 8]} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  )
}

/** The air bridge reaching from the terminal to a parked aircraft. */
export function AirBridge({ p, mats, reach = 14 }: { p: Vec3; mats: AirMats; reach?: number }) {
  return (
    <group position={p}>
      <C p={[0, 2.2, 0]} r={2.1} h={4.4} m={mats.wall} sides={20} />
      <group position={[0, 3.4, -reach / 2]}>
        <B p={[0, 0, 0]} s={[2.6, 2.4, reach]} m={mats.wall} />
        <mesh position={[1.32, 0.3, 0]} rotation-y={Math.PI / 2} material={mats.glass}>
          <planeGeometry args={[reach * 0.9, 1.1]} />
        </mesh>
        <mesh position={[-1.32, 0.3, 0]} rotation-y={Math.PI / 2} material={mats.glass}>
          <planeGeometry args={[reach * 0.9, 1.1]} />
        </mesh>
      </group>
      <B p={[0, 3.4, -reach - 0.8]} s={[3, 2.8, 1.6]} m={mats.steel} />
      {[-1, 1].map((s) => <C key={s} p={[s * 0.9, 1.7, -reach - 0.4]} r={0.12} h={3.4} m={mats.steel} />)}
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
      {/* Lead-in lines to each stand, and the stop bar at the end of them. */}
      {STANDS.map((x) => (
        <group key={x}>
          <mesh position={[x, 0.01, STAND_Z - 22]} rotation-x={-Math.PI / 2} material={paint}>
            <planeGeometry args={[0.35, 44]} />
          </mesh>
          <mesh position={[x, 0.01, STAND_Z + 4]} rotation-x={-Math.PI / 2} material={paint}>
            <planeGeometry args={[7, 0.4]} />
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
      {/* Apron floodlights. */}
      {span(4, -70, 70).map((x) => (
        <group key={x} position={[x, 0, APRON_FROM - 54]}>
          <C p={[0, 11, 0]} r={0.3} h={22} m={mats.steel} />
          <B p={[0, 22.4, 0]} s={[4, 0.5, 1]} m={mats.dark} />
          <B p={[0, 22.1, 0]} s={[3.6, 0.12, 0.8]} m={mats.glow} />
        </group>
      ))}
    </Merged>
  )
}
