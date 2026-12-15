import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Movie } from '../../data/cinema/types'
import type { DeviceTier } from '../../hooks/useDeviceTier'
import { makeText, PosterCard, tone, useOwn } from '../world/parts'
import { FLY, gallery, GAP, launchOrder, useGallery } from './gallery'
import { HALL, light } from './GrandHall'
import { hall } from './hall'
import { cinemaSound } from './sound'

// The poster gallery. The great screen at the end of the hall counts down, then fires the films at
// the visitor one by one, lowest rank first; each lands in its place with a ring of light, and
// number one comes last, to the front. Everything paints its own light: no lamps to slow it down.

const SIZE: [number, number] = [2.4, 3.6]
const mix = THREE.MathUtils.lerp
/** Where a poster comes out of the screen. */
const MOUTH = { y: 4.5, z: HALL.back + 4.2 }
/** Where posters wait, unseen behind the end wall, so they are ready to draw the moment they fly. */
const WAIT_Z = HALL.back - 8

interface Slot {
  x: number
  y: number
  z: number
  s: number
  turn: number
  tilt: number
}
/** The gallery's shape, by rank: number one in front, the rest around and behind it, rising as they go back. */
function slotsFor(n: number, tall: boolean): Slot[] {
  const wide: Slot[] = [
    { x: 0, y: 2.15, z: -4.4, s: 1, turn: 0, tilt: 0 },
    { x: -3.2, y: 2.05, z: -5.7, s: 0.82, turn: 0.38, tilt: 0 },
    { x: 3.2, y: 2.05, z: -5.7, s: 0.82, turn: -0.38, tilt: 0 },
    { x: -7.0, y: 2.35, z: -7.6, s: 0.78, turn: 0.6, tilt: 0 },
    { x: 7.0, y: 2.35, z: -7.6, s: 0.78, turn: -0.6, tilt: 0 },
    { x: -3.3, y: 6.3, z: -12, s: 0.7, turn: 0.18, tilt: 0.1 },
    { x: 3.3, y: 6.3, z: -12, s: 0.7, turn: -0.18, tilt: 0.1 },
    { x: -8.2, y: 6.0, z: -13.5, s: 0.7, turn: 0.5, tilt: 0.08 },
    { x: 8.2, y: 6.0, z: -13.5, s: 0.7, turn: -0.5, tilt: 0.08 },
    { x: 0, y: 7.4, z: -16.5, s: 0.62, turn: 0, tilt: 0.12 },
  ]
  // Upright screens see little above the front poster: two rows behind it, two films beside it.
  const upright: Slot[] = [
    { x: 0, y: 2.1, z: -4.4, s: 0.72, turn: 0, tilt: 0 },
    { x: -2.1, y: 5.4, z: -8.9, s: 0.55, turn: 0.2, tilt: 0.08 },
    { x: 0, y: 5.6, z: -9.3, s: 0.55, turn: 0, tilt: 0.08 },
    { x: 2.1, y: 5.4, z: -8.9, s: 0.55, turn: -0.2, tilt: 0.08 },
    { x: -3.6, y: 9.0, z: -13.9, s: 0.55, turn: 0.2, tilt: 0.12 },
    { x: -1.2, y: 9.2, z: -14.3, s: 0.55, turn: 0.06, tilt: 0.12 },
    { x: 1.2, y: 9.2, z: -14.3, s: 0.55, turn: -0.06, tilt: 0.12 },
    { x: 3.6, y: 9.0, z: -13.9, s: 0.55, turn: -0.2, tilt: 0.12 },
    { x: -2.2, y: 1.45, z: -6.9, s: 0.5, turn: 0.38, tilt: 0 },
    { x: 2.2, y: 1.45, z: -6.9, s: 0.5, turn: -0.38, tilt: 0 },
  ]
  const shape = tall ? upright : wide
  // More films than places: the extra ones go further back still.
  return Array.from({ length: n }, (_, i) => shape[i] ?? { ...shape[shape.length - 1 - (i % 4)], z: shape[shape.length - 1 - (i % 4)].z - 6 })
}

/** Shared by every poster in one run of the show. */
interface Run {
  /** When the first poster left the screen, in scene seconds. */
  t0: number | null
  landed: Set<string>
  /** A flash in the screen each time a poster leaves it. */
  pulse: number
}

// ---------------------------------------------------------------------------------------------
// Materials

const trailMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uA: { value: 0 }, uHead: { value: tone('#ffd98a') }, uTail: { value: tone('#ff4fa0') } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float uA; uniform vec3 uHead, uTail;
      void main() {
        // Clamped: across a long thin triangle the coordinates can stray a hair outside 0 to 1, and a
        // negative number to a power is not a number, which the glow would spread over the whole picture.
        vec2 uv = clamp(vUv, 0.0, 1.0);
        float across = 1.0 - pow(abs(uv.x * 2.0 - 1.0), 1.6);
        float along = pow(1.0 - uv.y, 1.3);
        vec3 c = mix(uHead, uTail, uv.y);
        gl_FragColor = vec4(pow(c, vec3(2.2)) * 1.4, across * along * uA * 0.75);
        #include <colorspace_fragment>
      }`,
  })

const ringMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uHalf: { value: new THREE.Vector2(SIZE[0] / 2, SIZE[1] / 2) }, uColor: { value: tone('#ffd06b') } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float uT; uniform vec2 uHalf; uniform vec3 uColor;
      float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main() {
        vec2 p = (vUv - 0.5) * uHalf * 2.0 * 1.9;
        float d = box(p, uHalf * (1.0 + uT * 0.6), 0.14);
        float line = exp(-abs(d) * 22.0) + exp(-abs(d) * 4.5) * 0.3;
        float a = line * pow(max(0.0, 1.0 - uT), 2.0) * step(0.001, uT) * step(uT, 0.999);
        gl_FragColor = vec4(pow(uColor, vec3(2.2)) * 1.5, a);
        #include <colorspace_fragment>
      }`,
  })

const sparkMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uColor: { value: tone('#ffe3a3') } },
    vertexShader: /* glsl */ `
      attribute vec2 aSeed; uniform float uT; varying float vA;
      void main() {
        float a = aSeed.x * 6.2832;
        float go = 1.0 - pow(max(0.0, 1.0 - uT), 3.0);
        vec3 p = vec3(cos(a) * 1.25, sin(a) * 1.85, 0.0) * (1.0 + go * (0.5 + aSeed.y * 1.1));
        p.z += go * (0.3 + aSeed.y * 0.5);
        p.y -= uT * uT * 0.6;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA = (1.0 - uT) * step(0.001, uT) * step(uT, 0.999);
        gl_PointSize = (9.0 + aSeed.y * 10.0) * (1.0 - uT * 0.6) * (6.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(pow(uColor, vec3(2.2)) * 1.6, smoothstep(0.5, 0.0, d) * vA);
        #include <colorspace_fragment>
      }`,
  })

const SPARKS = (() => {
  const n = 30
  const s = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    s[i * 2] = i / n + Math.random() * 0.03
    s[i * 2 + 1] = Math.random()
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
  g.setAttribute('aSeed', new THREE.BufferAttribute(s, 2))
  return g
})()

// ---------------------------------------------------------------------------------------------
// One poster

const towards = new THREE.Vector3()
const ahead = new THREE.Vector3()

/** Where a flying poster is, a share `p` of the way from the screen to its place. */
function flight(p: number, slot: Slot, out: { x: number; y: number; z: number; turn: number; tilt: number; roll: number; scale: number }) {
  const side = Math.sign(slot.x) || 1
  // Leaves fast and brakes hard: most of the way is covered in the first third of the time.
  const e = 1 - (1 - p) ** 3.2
  const e2 = 1 - (1 - p) ** 2
  out.x = mix(slot.x * 0.1, slot.x, e)
  out.y = mix(MOUTH.y, slot.y, e) + Math.sin(Math.PI * e) * 0.6
  out.z = mix(MOUTH.z, slot.z, e)
  out.turn = mix(-side * 0.95, slot.turn, e2)
  out.tilt = mix(0.4, slot.tilt, e2)
  out.roll = mix(side * 0.45, 0, e2)
  out.scale = mix(0.28, slot.s, e)
}

function Flyer({ movie, rank, count, slot, run, still, tall }: { movie: Movie; rank: number; count: number; slot: Slot; run: Run; still: boolean; tall: boolean }) {
  const camera = useThree((s) => s.camera)
  const id = movie.id
  const own = useOwn(() => ({ trail: trailMaterial(), ring: ringMaterial(), sparks: sparkMaterial(), geo: new THREE.BufferGeometry(), edge: new THREE.MeshBasicMaterial({ color: '#1d1245', toneMapped: false }) }))
  const trail = useRef<THREE.Mesh>(null)
  const burst = useRef<THREE.Group>(null)
  const life = useMemo(() => ({ gather: 0, part: 0, start: null as number | null, landed: null as number | null, shown: null as number | null, lift: 0, pk: 0, away: 0, t: 0, frames: 0, a: { x: 0, y: 0, z: 0, turn: 0, tilt: 0, roll: 0, scale: 0 }, b: { x: 0, y: 0, z: 0, turn: 0, tilt: 0, roll: 0, scale: 0 } }), [])
  const order = launchOrder(rank, count)

  useMemo(() => {
    own.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3))
    own.geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2))
    own.geo.setIndex([0, 2, 1, 2, 3, 1])
  }, [own])

  const land = (t: number) => {
    life.landed = t
    run.landed.add(id)
    const g = gallery.get()
    gallery.set({ landed: run.landed.size })
    if (run.landed.size >= g.films.length && g.phase === 'launch') gallery.set({ phase: 'done' })
  }

  return (
    <>
      <PosterCard
        film={movie}
        size={SIZE}
        video={!still}
        still={still}
        rank={() => {
          const g = gallery.get()
          return g.phase === 'done' && !g.picked && !g.zone && (g.over ?? g.sel) === id ? 0 : Infinity
        }}
        onHover={(on) => {
          const g = gallery.get()
          if (on) {
            gallery.set({ over: id, ...(g.phase === 'done' ? { sel: id, wall: null } : {}) })
            hall.set({ over: id })
          } else if (g.over === id) {
            gallery.set({ over: null })
            hall.set({ over: null })
          }
        }}
        onPick={() => gallery.acts.open(id)}
        pose={(time, hover, out) => {
          const t = still ? performance.now() / 1000 : time
          const dt = THREE.MathUtils.clamp(t - life.t, 0, 0.05)
          life.t = t
          life.frames++
          const g = gallery.get()
          const tr = trail.current
          const bu = burst.current

          // When does this one go?
          if (life.start === null && life.shown === null) {
            if (g.quick || still || (g.phase === 'done' && run.t0 === null)) life.shown = t
            else if (run.t0 !== null) {
              const at = Math.max(run.t0 + order * GAP, t)
              if (t >= at) {
                life.start = at
                run.pulse = 1
                if (g.phase === 'launch') hall.set({ at: rank })
                cinemaSound.launch()
              }
            }
          }
          // Skipped mid-flight: straight to its place.
          if (life.start !== null && life.landed === null && g.quick && life.shown === null) life.shown = t

          let fade = 0
          let settle = 0
          let ring = 0
          const a = life.a
          if (life.shown !== null) {
            Object.assign(a, { x: slot.x, y: slot.y, z: slot.z, turn: slot.turn, tilt: slot.tilt, roll: 0, scale: slot.s })
            fade = still ? 1 : Math.min(1, (t - life.shown) / 0.45)
            settle = 1
            if (!run.landed.has(id)) land(t)
          } else if (life.start !== null) {
            const p = Math.min(1, (t - life.start) / FLY)
            flight(p, slot, a)
            fade = Math.min(1, p / 0.08)
            if (p >= 1 && life.landed === null) {
              land(t)
              cinemaSound.land(rank === 0)
            }
            if (life.landed !== null) {
              // The landing: a give towards the visitor and back, a ring of light, sparks.
              const k = t - life.landed
              a.z += 0.32 * Math.exp(-5 * k) * Math.sin(15 * k)
              a.scale *= 1 + 0.045 * Math.exp(-6 * k) * Math.sin(18 * k)
              ring = Math.min(1, k / 0.95)
              settle = THREE.MathUtils.smoothstep(k, 0.4, 2)
            }
            // The streak behind it, from where it was a moment ago.
            if (tr) {
              const head = Math.min(1, p)
              const tail = Math.max(0, Math.min(1, (t - life.start) / FLY - 0.26))
              const b = life.b
              flight(tail, slot, b)
              const strength = (1 - tail) * (head - tail) * 3
              ;(tr.material as THREE.ShaderMaterial).uniforms.uA.value = Math.min(1, strength)
              const pos = own.geo.attributes.position as THREE.BufferAttribute
              const w0 = SIZE[0] * a.scale * 0.36
              const w1 = SIZE[0] * b.scale * 0.08
              towards.set(a.x - b.x, a.y - b.y, a.z - b.z)
              ahead.set(camera.position.x - a.x, camera.position.y - a.y, camera.position.z - a.z)
              const sideV = towards.clone().cross(ahead).normalize()
              if (!Number.isFinite(sideV.x)) sideV.set(1, 0, 0)
              pos.setXYZ(0, a.x - sideV.x * w0, a.y - sideV.y * w0, a.z - sideV.z * w0)
              pos.setXYZ(1, a.x + sideV.x * w0, a.y + sideV.y * w0, a.z + sideV.z * w0)
              pos.setXYZ(2, b.x - sideV.x * w1, b.y - sideV.y * w1, b.z - sideV.z * w1)
              pos.setXYZ(3, b.x + sideV.x * w1, b.y + sideV.y * w1, b.z + sideV.z * w1)
              pos.needsUpdate = true
              own.geo.computeBoundingSphere()
            }
          } else {
            // Waiting its turn, out of sight behind the end wall.
            Object.assign(a, { x: 0, y: MOUTH.y, z: WAIT_Z, turn: 0, tilt: 0, roll: 0, scale: 0.3 })
            fade = 0.02
          }
          if (tr) tr.visible = life.frames < 4 || (life.start !== null && life.shown === null && (tr.material as THREE.ShaderMaterial).uniforms.uA.value > 0.002)
          if (tr && life.shown !== null) (tr.material as THREE.ShaderMaterial).uniforms.uA.value = 0
          if (bu) {
            own.ring.uniforms.uT.value = still ? 0 : ring
            own.sparks.uniforms.uT.value = still ? 0 : ring
            bu.visible = life.frames < 4 || (ring > 0 && ring < 1)
            bu.position.set(slot.x, slot.y, slot.z)
            bu.rotation.set(slot.tilt, slot.turn, 0)
            bu.scale.setScalar(slot.s * (rank === 0 ? 1.1 : 1))
          }

          // A slow life of its own once it is in place.
          const f = still ? 0 : settle
          const ph = rank * 1.7
          let x = a.x + Math.sin(t * 0.37 + ph) * 0.05 * f
          let y = a.y + Math.sin(t * 0.58 + ph) * 0.09 * f
          let z = a.z + Math.sin(t * 0.29 + ph) * 0.08 * f
          let turn = a.turn + Math.sin(t * 0.41 + ph) * 0.045 * f * (1 - hover)
          let tilt = a.tilt

          // Pointed at or chosen: it comes closer and turns to face the visitor.
          const goal = Math.max(hover, g.phase === 'done' && g.sel === id && !g.over ? 0.22 : 0, g.over === id ? 1 : 0)
          life.lift += (goal - life.lift) * Math.min(1, dt * 6)
          const lift = life.lift * settle
          if (lift > 0) {
            towards.set(camera.position.x - x, camera.position.y - y, camera.position.z - z)
            const far = towards.length()
            towards.normalize()
            // Far enough to clear the posters in front of it.
            const by = lift * Math.min(3.2, far * 0.32) * (tall ? 0.8 : 1)
            x += towards.x * by
            y += towards.y * by
            z += towards.z * by
            turn = mix(turn, Math.atan2(camera.position.x - x, camera.position.z - z), lift)
            tilt = mix(tilt, Math.atan2(y - camera.position.y, Math.hypot(camera.position.x - x, camera.position.z - z)), lift * 0.8)
          }
          // Chosen: it flies to the visitor while the rest fall back into the dark.
          const picked = g.picked
          life.pk = picked === id ? Math.min(1, life.pk + dt * 1.2) : 0
          life.away += ((picked && picked !== id ? 1 : 0) - life.away) * Math.min(1, dt * 3)
          let bright = light.uLamp.value * (0.84 + 0.26 * lift) * (1 - 0.65 * life.away)
          z -= life.away * 2.2
          // While a trailer wall is visited, the posters draw together in the middle, out of its way.
          // For the main screen they part instead, like curtains, to let the visitor down the middle.
          life.gather += ((g.zone && g.zone !== 'main' ? 1 : 0) - life.gather) * Math.min(1, dt * 2.2)
          life.part += ((g.zone === 'main' ? 1 : 0) - life.part) * Math.min(1, dt * 2.2)
          const k = THREE.MathUtils.smoothstep(life.gather, 0, 1)
          const part = THREE.MathUtils.smoothstep(life.part, 0, 1)
          x *= 1 - 0.6 * k
          x += (Math.sign(slot.x) || (rank % 2 ? 1 : -1)) * part * (tall ? 3.2 : 4.2)
          bright *= 1 - 0.45 * part
          bright *= 1 - 0.4 * k
          if (life.pk > 0) {
            const k = THREE.MathUtils.smootherstep(life.pk, 0, 1)
            camera.getWorldDirection(ahead).multiplyScalar(3.4).add(camera.position)
            x = mix(x, ahead.x, k)
            y = mix(y, ahead.y, k)
            z = mix(z, ahead.z, k)
            turn = mix(turn, camera.rotation.y, k)
            tilt = mix(tilt, camera.rotation.x, k)
            bright = 1
          }
          out.x = x
          out.y = y
          out.z = z
          out.turn = turn
          out.tilt = tilt
          out.roll = a.roll
          out.scale = a.scale * (1 + lift * 0.05) * (1 - 0.3 * k)
          out.fade = fade
          out.bright = bright
          const flash = life.landed !== null ? Math.exp(-2.6 * (t - life.landed)) : 0
          out.glow = Math.min(1, flash + lift * 0.9 + (rank === 0 ? 0.35 * settle : 0))
        }}
      >
        {/* A poster with some body to it. */}
        <mesh position-z={-0.045} material={own.edge}>
          <boxGeometry args={[SIZE[0] * 0.995, SIZE[1] * 0.995, 0.08]} />
        </mesh>
      </PosterCard>
      <mesh ref={trail} geometry={own.geo} material={own.trail} frustumCulled={false} renderOrder={6} />
      <group ref={burst}>
        <mesh material={own.ring} renderOrder={7}>
          <planeGeometry args={[SIZE[0] * 1.9, SIZE[1] * 1.9]} />
        </mesh>
        <points geometry={SPARKS} material={own.sparks} frustumCulled={false} renderOrder={8} />
      </group>
    </>
  )
}

// ---------------------------------------------------------------------------------------------
// The screen's countdown, and the flash as each poster leaves it

function ScreenShow({ run, still }: { run: Run; still: boolean }) {
  const phase = useGallery((s) => s.phase)
  const since = useRef<{ phase: string; t: number }>({ phase: '', t: 0 })
  const own = useOwn(() => ({
    digits: makeText(768, 256, (c, w, h) => {
      c.font = '800 200px Sora, system-ui, sans-serif'
      c.fillStyle = '#fff'
      ;['3', '2', '1'].forEach((d, i) => c.fillText(d, (w / 3) * (i + 0.5), h / 2 + 10))
    }),
    mat: new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uCount: { value: -1 }, uDigits: { value: null as THREE.Texture | null }, uPulse: { value: 0 }, uLaunch: { value: 0 }, uAccent: light.uAccent, uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform float uCount, uPulse, uLaunch, uTime; uniform sampler2D uDigits; uniform vec3 uAccent;
        float ln(float d, float w) { return 1.0 - smoothstep(w * 0.5, w * 1.6, abs(d)); }
        void main() {
          vec2 p = vUv - 0.5; p.x *= 12.0 / 6.6;
          float r = length(p);
          vec3 white = vec3(1.0, 0.95, 0.86);
          vec3 c = vec3(0.0); float a = 0.0;
          if (uCount >= 0.0) {
            // A scanning beam runs down the screen.
            float s = clamp(uCount / 0.95, 0.0, 1.0);
            float y = 1.0 - s;
            float scan = (exp(-abs(vUv.y - y) * 70.0) + step(y, vUv.y) * 0.08 * (1.0 - s)) * step(uCount, 0.95);
            c += white * scan; a += scan;
            // Then a film leader: three, two, one.
            float k = (uCount - 0.95) / 0.6;
            if (k >= 0.0 && k < 3.0) {
              float n = floor(k); float f = fract(k);
              float ang = fract(atan(p.x, p.y) / 6.2832 + 1.0);
              float wedge = step(ang, f) * step(r, 0.36) * 0.28;
              float lines = (ln(r - 0.42, 0.006) + ln(r - 0.36, 0.005) + (ln(p.x, 0.004) + ln(p.y, 0.004)) * step(r, 0.47) * 0.5);
              vec2 d = p / vec2(0.5, 0.5) + 0.5;
              float digit = 0.0;
              if (d.x > 0.0 && d.x < 1.0 && d.y > 0.0 && d.y < 1.0) digit = texture2D(uDigits, vec2((d.x + n) / 3.0, d.y)).a;
              float fadeOut = 1.0 - smoothstep(0.85, 1.0, f) * step(2.0, n);
              c += (white * (lines + digit) + pow(uAccent, vec3(2.2)) * wedge * 2.0) * fadeOut;
              a += (lines + digit + wedge) * fadeOut;
            }
          }
          // The mouth the posters come out of: a soft glow, and a flash each time one leaves.
          float glow = exp(-r * 5.5) * uPulse * 1.4 + exp(-r * 2.2) * uLaunch * (0.2 + 0.05 * sin(uTime * 3.0));
          float ring = ln(r - (0.08 + (1.0 - uPulse) * 0.5), 0.012) * uPulse;
          c += pow(uAccent, vec3(2.2)) * glow * 1.6 + white * ring * 0.8;
          a += glow + ring;
          gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));
          #include <colorspace_fragment>
        }`,
    }),
  }))
  useEffect(() => void (own.mat.uniforms.uDigits.value = own.digits), [own])
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = clock.elapsedTime
    if (since.current.phase !== phase) since.current = { phase, t }
    const u = own.mat.uniforms
    u.uCount.value = phase === 'count' && !still ? t - since.current.t : -1
    // The first launch starts the clock for the whole run.
    if (phase === 'launch' && run.t0 === null) run.t0 = t + 0.15
    u.uPulse.value = run.pulse
    run.pulse = Math.max(0, run.pulse - dt * 2.2)
    u.uLaunch.value += ((phase === 'launch' && !still ? 1 : 0) - u.uLaunch.value) * Math.min(1, dt * 3)
    u.uTime.value = t
  })
  return (
    <mesh position={[0, MOUTH.y, HALL.back + 3.7]} material={own.mat} renderOrder={3}>
      <planeGeometry args={[12, 6.6]} />
    </mesh>
  )
}

// ---------------------------------------------------------------------------------------------

/** The poster gallery, in the lobby's hall. */
export default function Launch({ still, tier }: { still: boolean; tier: DeviceTier }) {
  const films = useGallery((s) => s.films)
  const key = useGallery((s) => s.key)
  const tall = useThree((s) => s.size.width < s.size.height)
  const slots = useMemo(() => slotsFor(films.length, tall), [films.length, tall])
  // A fresh run for every set of films.
  const run = useMemo<Run>(() => ({ t0: null, landed: new Set(), pulse: 0 }), [key]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => void (document.body.style.cursor = ''), [])
  return (
    <>
      <ScreenShow run={run} still={still} />
      {films.map((m, i) => (
        <Suspense key={`${key}:${m.id}`} fallback={null}>
          <Flyer movie={m} rank={i} count={films.length} slot={slots[i]} run={run} still={still} tall={tall || tier === 'mobile'} />
        </Suspense>
      ))}
    </>
  )
}
