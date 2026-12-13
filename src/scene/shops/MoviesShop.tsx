import { Suspense, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { usePoster, runClips } from '../../cinema/clips'
import { doorLive } from '../../cinema/doorLive'
import type { Movie } from '../../data/cinema/types'
import { auraStore, useAura } from '../../store/useAuraStore'
import { dayLive } from '../../store/useDayNight'
import { useFrame } from '../cityFrame'
import { B, C, SIDES } from '../landmarks/kit'
import { useMats } from '../materials'
import Merged from '../Merged'
import { Chhatri } from '../parts'
import { canvasTexture, redraw } from '../signage'
import { fillInstances, latheGeo, mat4, onionGeo } from '../utils'
import { archShape, archTube } from './cinema/arch'
import { FilmScreen, useTicker } from './cinema/Leds'
import { drawGateway, drawName, makeCarpet, makeChase, makeGlass, makePassage } from './cinema/paint'
import { useFilms } from './cinema/useFilms'
import CinemaCard from './CinemaCard'
import { useOwned } from './kit'

/** The great arch that frames the glass, in metres. */
const GATE = { half: 9.4, high: 18.4, inner: 8.1, spring: 8.6, apex: 16.6, back: 4.1, front: 5.7 }
/** Two glass leaves that slide apart. */
const DOOR = { half: 2.1, high: 3.9, z: 4.75 }
/** Height of the forecourt, and of the floor inside. */
const STEP = 0.15
const CANOPY = { half: 5.7, low: 4.75, high: 6.75, front: 8.3 }
const PASSAGE = 10.6
const POSTER: [number, number] = [2.1, 3.15]
/** Doors, passage and posters are only drawn this near; from further away they can't be made out. */
const CLOSE = 70
const UNDER = 48

function bulbs() {
  const out: THREE.Matrix4[] = []
  const { half, low, high, front } = CANOPY
  const z = front + 0.1
  for (let i = 0; i <= 38; i++) {
    const x = -half + 0.12 + (i / 38) * (half - 0.12) * 2
    out.push(mat4([x, high - 0.12, z]), mat4([x, low + 0.58, z]))
  }
  for (let i = 1; i < 5; i++) for (const s of SIDES) out.push(mat4([s * (half - 0.12), low + 0.58 + (i / 5) * (high - low - 0.7), z]))
  // Rows of lamps under the canopy light the way in.
  for (let i = 0; i < UNDER / 4; i++) for (let j = 0; j < 4; j++) out.push(mat4([-half + 0.6 + (i / 11) * (half - 0.6) * 2, low - 0.02, front - 0.5 - j * 0.95]))
  return out
}

/** Upright fins of light on the wings and the great block behind. */
function fins() {
  const out: THREE.Matrix4[] = []
  for (const s of SIDES) {
    for (const x of [10.1, 10.65, 18.5, 19.1]) out.push(mat4([s * x, 10.2, 3.25], 0, [0.1, 11.4, 0.1]))
    for (let i = 0; i < 6; i++) out.push(mat4([s * 19.9, 12.6, -8.5 - i * 2.2], 0, [0.1, 23, 0.14]))
    for (const x of [5.2, 19.6]) out.push(mat4([s * x, 20.7, -6.6], 0, [0.12, 7.6, 0.12]))
  }
  return out
}

/** A lit case with one of the films in it; its preview plays when you are near. */
function PosterCase({ x, film, frame, edge }: { x: number; film: Movie; frame: THREE.Material; edge: THREE.Material }) {
  const poster = usePoster(film, POSTER, true)
  const ref = useRef<THREE.Mesh>(null)
  const at = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, clock }) => {
    if (!ref.current) return
    const u = poster.material.uniforms
    u.uTime.value = clock.elapsedTime
    u.uBright.value = 0.95 + dayLive.glow * 0.35
    const d = ref.current.getWorldPosition(at).distanceTo(camera.position)
    if (poster.clip) poster.clip.rank = auraStore.get().mode === 'walk' && d < 30 ? d : Infinity
  })
  return (
    <group position={[x, 2.45, 3.2]}>
      <mesh material={frame} castShadow>
        <boxGeometry args={[POSTER[0] + 0.4, POSTER[1] + 0.4, 0.24]} />
      </mesh>
      <mesh position-z={0.04} material={edge}>
        <boxGeometry args={[POSTER[0] + 0.14, POSTER[1] + 0.14, 0.2]} />
      </mesh>
      <mesh ref={ref} position-z={0.155} material={poster.material}>
        <planeGeometry args={POSTER} />
      </mesh>
    </group>
  )
}

/** Raj Mahal Talkies: a palace gateway of stone and glass under a gold dome, with films on every wall and doors that open onto the lobby. */
export default function MoviesShop() {
  const m = useMats()
  const { city } = m
  const inCity = useAura((s) => s.inCity)
  const films = useFilms()
  const ticker = useTicker(films, CANOPY.half * 2, 0.42)
  const lamps = useRef<THREE.InstancedMesh>(null)
  const ribs = useRef<THREE.InstancedMesh>(null)
  const beams = useRef<THREE.Group>(null)
  const close = useRef<THREE.Group>(null)
  const leaves = useRef<THREE.Group>(null)
  const call = useRef(0)
  const matrices = useMemo(bulbs, [])
  const upright = useMemo(fins, [])

  const own = useOwned(() => {
    const name = canvasTexture(2048, 260, drawName)
    const gate = canvasTexture(1024, 1002, drawGateway)
    // The wall's own coordinates are metres, so this fits the drawing to it.
    gate.repeat.set(1 / (GATE.half * 2), 1 / GATE.high)
    gate.offset.set(0.5, 0)
    // The name uses the cinema's own font, which the homepage doesn't otherwise load.
    void import('@fontsource/sora/latin-800.css')
      .then(() => document.fonts.load('800 64px Sora'))
      .then(() => redraw(name))
      .catch(() => undefined)

    const at = (x: number, y: number) => new THREE.Vector2(x, y)
    const wall = new THREE.Shape([at(-GATE.half, 0), at(GATE.half, 0), at(GATE.half, GATE.high), at(-GATE.half, GATE.high)])
    wall.holes.push(new THREE.Path(archShape(GATE.inner, GATE.spring, GATE.apex).reverse()))
    const glass = new THREE.Shape([at(-8.8, STEP), at(8.8, STEP), at(8.8, 17.2), at(-8.8, 17.2)])
    glass.holes.push(new THREE.Path([at(-DOOR.half, STEP + 0.001), at(-DOOR.half, STEP + DOOR.high), at(DOOR.half, STEP + DOOR.high), at(DOOR.half, STEP + 0.001)]))
    return {
      name,
      gate,
      gateGeo: new THREE.ExtrudeGeometry(wall, { depth: GATE.front - GATE.back, bevelEnabled: false }),
      glassGeo: new THREE.ShapeGeometry(glass),
      outline: archTube(GATE.inner, GATE.spring, GATE.apex, 0.09),
      inner: archTube(6.3, 8.4, 14.1, 0.055),
      heart: archTube(4.5, 8, 11.8, 0.04),
      bulbGeo: new THREE.SphereGeometry(0.075, 8, 6),
      finGeo: new THREE.BoxGeometry(1, 1, 1),
      stone: new THREE.MeshStandardMaterial({ map: gate, roughness: 0.55, emissive: '#ffffff', emissiveMap: gate, emissiveIntensity: 0.1 }),
      dark: new THREE.MeshStandardMaterial({ color: '#1d1046', roughness: 0.4, metalness: 0.35, emissive: '#4b22d6', emissiveIntensity: 0.1 }),
      ivory: new THREE.MeshStandardMaterial({ color: '#efe4ff', roughness: 0.5, emissive: '#b79cff', emissiveIntensity: 0.08 }),
      dome: new THREE.MeshStandardMaterial({ color: '#e0a63a', metalness: 0.75, roughness: 0.28, emissive: '#ff9a2e', emissiveIntensity: 0.05 }),
      floor: new THREE.MeshStandardMaterial({ color: '#2a1a52', roughness: 0.18, metalness: 0.4 }),
      pane: new THREE.MeshStandardMaterial({ color: '#c9b8ff', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.2, depthWrite: false }),
      sign: new THREE.MeshBasicMaterial({ map: name }),
      glass: makeGlass(),
      passage: makePassage(PASSAGE),
      carpet: makeCarpet(),
      gold: makeChase('#ffb02e', { count: 2, pace: 0.35, base: 0.75, peak: 2.6 }),
      violet: makeChase('#8a5cff', { count: 2, pace: -0.3, base: 0.7, peak: 2.4 }),
      fin: makeChase('#7d4dff', { count: 1, pace: 0.4, base: 0.35, peak: 2.6, along: 'y' }),
      warm: new THREE.MeshBasicMaterial({ color: '#ffc83d' }),
      bulb: new THREE.MeshBasicMaterial(),
      beam: new THREE.MeshBasicMaterial({ color: '#d9c8ff', transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    }
  })

  useLayoutEffect(() => {
    if (lamps.current) fillInstances(lamps.current, matrices, matrices.map(() => '#ffffff'))
    if (ribs.current) fillInstances(ribs.current, upright)
  }, [matrices, upright])

  const color = useMemo(() => new THREE.Color(), [])
  const here = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock, camera }, rawDt) => {
    const t = clock.elapsedTime
    const g = dayLive.glow
    const s = auraStore.get()
    // Someone is at the door, pointing at the building or on their way: the entrance lights up for them.
    const coming = s.phase === 'moving' && s.command?.cmd.type === 'enter' && s.command.cmd.id === 'movies'
    call.current += ((s.nearCinema || s.hovered === 'movies' || coming ? 1 : 0) - call.current) * Math.min(1, rawDt * 2.5)
    const lit = Math.max(call.current * 0.6, doorLive.light)

    if (leaves.current && close.current) {
      close.current.visible = leaves.current.getWorldPosition(here).distanceTo(camera.position) < CLOSE
      leaves.current.children.forEach((leaf, i) => (leaf.position.x = (i ? 1 : -1) * (DOOR.half / 2 + doorLive.open * (DOOR.half - 0.12))))
    }
    const mesh = lamps.current
    if (mesh) {
      for (let i = 0; i < matrices.length; i++) {
        // Round the sign they chase each other; underneath they simply glow.
        const on = i >= matrices.length - UNDER ? 0.75 + lit * 0.7 : Math.sin(i * 1.3 - t * 6) > 0.2 ? 1 : 0.3
        mesh.setColorAt(i, color.setRGB(3 * on, 2.2 * on, 0.9 * on))
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    for (const x of [own.glass, own.passage, own.carpet, own.gold, own.violet, own.fin]) x.uniforms.uTime.value = t
    own.glass.uniforms.uPower.value = 0.75 + g * 0.45 + lit * 0.45
    own.glass.uniforms.uDay.value = 1 - g
    own.passage.uniforms.uPower.value = 0.95 + lit * 0.45
    own.carpet.uniforms.uPower.value = 0.6 + g * 0.6
    own.carpet.uniforms.uCall.value = lit
    own.gold.uniforms.uPower.value = own.violet.uniforms.uPower.value = 0.8 + g * 0.6 + lit * 0.9
    own.fin.uniforms.uPower.value = 0.6 + g * 0.8
    own.stone.emissiveIntensity = 0.03 + g * 0.42 + lit * 0.14
    own.ivory.emissiveIntensity = 0.04 + g * 0.22
    own.dark.emissiveIntensity = 0.05 + g * 0.2
    own.dome.emissiveIntensity = 0.04 + g * 0.42
    own.sign.color.setScalar(0.95 + g * 0.55 + lit * 0.35)
    own.warm.color.set('#ffc83d').multiplyScalar(1 + g * 1.1 + lit * 0.6)
    // Searchlights only show after dark.
    own.beam.opacity = 0.06 * g
    if (beams.current) {
      beams.current.children[0].rotation.z = 0.4 + Math.sin(t * 0.4) * 0.3
      beams.current.children[1].rotation.z = -0.4 - Math.sin(t * 0.4 + 1.2) * 0.3
    }
    runClips(t)
  })

  const { half, low, high, front } = CANOPY
  return (
    <group>
      <Merged>
        {/* Forecourt, and the building behind the glass, with room left for the passage */}
        <B p={[0, STEP / 2, 6.6]} s={[18.8, STEP, 7]} m={own.floor} />
        <B p={[0, STEP / 4, 10.4]} s={[17.6, STEP / 2, 0.7]} m={own.floor} />
        <B p={[0, 11.4, -1.4]} s={[18.6, 13.9, 10.6]} m={own.dark} />
        {SIDES.map((s) => (
          <group key={s}>
            <B p={[s * 5.9, 2.3, -1.4]} s={[6.8, 4.6, 10.6]} m={own.dark} />
            {/* Slender towers at the corners of the gateway */}
            <C p={[s * 9.7, 0, 5.2]} r={0.62} h={18.9} m={own.ivory} />
            {[0.4, 6.4, 12.4, 18.6].map((y) => (
              <C key={y} p={[s * 9.7, y, 5.2]} r={0.78} h={0.32} m={m.gold} />
            ))}
            <Chhatri position={[s * 9.7, 18.9, 5.2]} scale={1.9} />
            <Chhatri position={[s * 18.4, 16.6, 1.8]} scale={2.1} />
            <Chhatri position={[s * 11.2, 16.6, 1.8]} scale={1.6} />
            {/* Planters either side of the steps */}
            <B p={[s * 7.4, STEP + 0.35, 8.7]} s={[2.6, 0.7, 1]} m={own.ivory} />
            <B p={[s * 7.4, STEP + 0.85, 8.7]} s={[2.3, 0.5, 0.75]} m={city.garden} />
          </group>
        ))}
        {/* Cornice over the arch, then the drum under the dome */}
        <B p={[0, GATE.high + 0.15, 4.9]} s={[19.3, 0.5, 2]} m={own.ivory} />
        <B p={[0, GATE.high + 0.5, 4.9]} s={[19.6, 0.16, 2.2]} m={m.gold} />
        <C p={[0, 18.3, -0.6]} r={4.5} h={1.9} m={own.ivory} />
        <C p={[0, 20.1, -0.6]} r={4.7} h={0.25} m={m.gold} />
        {/* Canopy */}
        <B p={[0, (low + high) / 2, (front + GATE.back) / 2]} s={[half * 2, high - low, front - GATE.back]} m={own.dark} />
        <B p={[0, high + 0.06, (front + GATE.back) / 2 + 0.1]} s={[half * 2 + 0.3, 0.12, front - GATE.back + 0.2]} m={m.gold} />
        {/* Door surround */}
        {SIDES.map((s) => (
          <B key={s} p={[s * (DOOR.half + 0.2), STEP + DOOR.high / 2, 4.5]} s={[0.4, DOOR.high, 0.9]} m={m.gold} />
        ))}
        <B p={[0, STEP + DOOR.high + 0.25, 4.5]} s={[DOOR.half * 2 + 0.8, 0.5, 0.9]} m={m.gold} />
      </Merged>

      <mesh position-z={GATE.back} geometry={own.gateGeo} material={own.stone} />
      <mesh position-z={GATE.back + 0.02} geometry={own.glassGeo} material={own.glass} />
      <mesh position={[0, 0, GATE.front + 0.04]} geometry={own.outline} material={own.gold} />
      <mesh position={[0, 0, GATE.back + 0.3]} geometry={own.inner} material={own.violet} />
      <mesh position={[0, 0, GATE.back + 0.3]} geometry={own.heart} material={own.gold} />

      {/* Light round the doors */}
      {SIDES.map((s) => (
        <mesh key={s} position={[s * (DOOR.half + 0.2), STEP + DOOR.high / 2, 4.97]} material={own.warm}>
          <boxGeometry args={[0.07, DOOR.high, 0.04]} />
        </mesh>
      ))}
      <mesh position={[0, STEP + DOOR.high + 0.25, 4.97]} material={own.warm}>
        <boxGeometry args={[DOOR.half * 2 + 0.47, 0.07, 0.04]} />
      </mesh>

      {/* Name, film titles running below it, and the bulbs round both */}
      <mesh position={[0, (low + high) / 2 + 0.26, front + 0.03]} material={own.sign}>
        <planeGeometry args={[half * 2, high - low - 0.5]} />
      </mesh>
      <mesh position={[0, low + 0.25, front + 0.03]} material={ticker}>
        <planeGeometry args={[half * 2, 0.42]} />
      </mesh>
      {SIDES.map((s) => (
        <mesh key={s} position={[s * (half + 0.02), low + 0.25, (front + GATE.back) / 2]} rotation-y={(s * Math.PI) / 2} material={own.warm}>
          <planeGeometry args={[front - GATE.back, 0.08]} />
        </mesh>
      ))}
      <instancedMesh ref={lamps} args={[own.bulbGeo, own.bulb, matrices.length]} />
      <instancedMesh ref={ribs} args={[own.finGeo, own.fin, upright.length]} />

      {/* Film screens: two over the roof line, one on each wing */}
      {SIDES.map((s) => (
        <group key={s}>
          <FilmScreen films={films} at={[s * 12.4, 20.7, -6.5]} size={[12.8, 7.2]} late={s < 0 ? 0 : 3} />
          <FilmScreen films={films} at={[s * 14.6, 10.3, 3.35]} size={[6.8, 10.2]} late={s < 0 ? 1 : 2} />
        </group>
      ))}

      {/* Gold dome */}
      <group position={[0, 20.2, -0.6]}>
        <mesh rotation-x={Math.PI / 2} position-y={0.1} material={own.violet}>
          <torusGeometry args={[4.62, 0.09, 8, 72]} />
        </mesh>
        <mesh geometry={onionGeo(4.3, 6, 40)} material={own.dome} />
        <mesh position-y={5.85} scale={1.5} geometry={latheGeo('cinema-finial', [[0.16, 0], [0.22, 0.2], [0.06, 0.4], [0.16, 0.6], [0.03, 0.8], [0, 1.6]], 12)} material={own.dome} />
        <group ref={beams}>
          {[-7, 7].map((x) => (
            <group key={x} position={[x, -1.2, -1.6]}>
              <mesh position-y={13} material={own.beam} raycast={() => undefined}>
                <cylinderGeometry args={[2.6, 0.24, 26, 20, 1, true]} />
              </mesh>
            </group>
          ))}
        </group>
      </group>

      <group ref={close}>
        {/* The way in, seen through the doors */}
        <mesh position={[0, STEP + 2.1, GATE.back - PASSAGE / 2]} material={own.passage}>
          <boxGeometry args={[4.6, 4.2, PASSAGE]} />
        </mesh>
        <group ref={leaves} position={[0, STEP, DOOR.z]}>
          {SIDES.map((s) => (
            <group key={s} position-x={(s * DOOR.half) / 2}>
              <mesh position-y={DOOR.high / 2} material={own.pane}>
                <planeGeometry args={[DOOR.half - 0.1, DOOR.high - 0.1]} />
              </mesh>
              {([[0, 0.05, DOOR.half, 0.1], [0, DOOR.high - 0.05, DOOR.half, 0.1], [-DOOR.half / 2 + 0.04, DOOR.high / 2, 0.08, DOOR.high], [DOOR.half / 2 - 0.04, DOOR.high / 2, 0.08, DOOR.high]] as const).map(([x, y, w, h], i) => (
                <mesh key={i} position={[x, y, 0]} material={m.gold}>
                  <boxGeometry args={[w, h, 0.09]} />
                </mesh>
              ))}
              {/* Handle: a bar of light */}
              <mesh position={[-s * (DOOR.half / 2 - 0.22), 1.5, 0.1]} material={own.warm}>
                <boxGeometry args={[0.06, 1.3, 0.06]} />
              </mesh>
            </group>
          ))}
        </group>

        <mesh position={[0, STEP + 0.02, 7.4]} rotation-x={-Math.PI / 2} material={own.carpet}>
          <planeGeometry args={[3.6, 5.4]} />
        </mesh>
        {[-2.15, 2.15].flatMap((x) =>
          [6.2, 8, 9.8].map((z) => (
            <group key={`${x}${z}`} position={[x, STEP, z]}>
              <mesh position-y={0.45} material={m.gold}>
                <cylinderGeometry args={[0.045, 0.06, 0.9, 10]} />
              </mesh>
              <mesh position-y={0.96} geometry={own.bulbGeo} material={own.warm} />
              {z < 9 && (
                <mesh position={[0, 0.72, 0.9]} rotation-x={Math.PI / 2} material={city.shopNeon.movies}>
                  <cylinderGeometry args={[0.025, 0.025, 1.8, 6]} />
                </mesh>
              )}
            </group>
          )),
        )}
        {films.length > 3 &&
          [-16.3, -12.9, 12.9, 16.3].map((x, i) => (
            <Suspense key={x} fallback={null}>
              <PosterCase x={x} film={films[i]} frame={own.dark} edge={own.warm} />
            </Suspense>
          ))}
      </group>
      {inCity && <CinemaCard />}
    </group>
  )
}
