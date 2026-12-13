import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../city/random'
import { getCategory, shopLocalToWorld } from '../data/categories'
import { useFrame } from '../scene/cityFrame'
import { canvasTexture } from '../scene/signage'
import { mat4, useDisposeOnUnmount } from '../scene/utils'
import { Instances } from '../scene/world/Instances'
import { useAura } from '../store/useAuraStore'
import { holdNight } from '../store/useDayNight'
import { CONCERT_SCREEN, MOVIE_SCREEN, MOVIE_SCREEN_TALL } from '../config/introScreens'
import { drawCollage } from './collage'
import { CUTS, FILM_LENGTH, HALL_AT, INTRO_VIDEO, shotAt, SHOTS } from './film'
import { cine } from './live'

const smooth = (t: number) => t * t * (3 - 2 * t)
const PACE = {
  steady: (k: number) => mix(k, smooth(k), 0.45),
  rush: (k: number) => mix(k, k * k, 0.6),
  land: (k: number) => mix(k, 1 - (1 - k) ** 3, 0.75),
}
/** A curve through any number of points; two make a straight line. */
const curve = (points: [number, number, number][]) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal')
const RAILS = SHOTS.map((s) => ({ path: curve(s.path), look: curve(s.look) }))
/** An unsteady hand: slow, never repeating. */
const sway = (t: number, seed: number) => Math.sin(t * 1.9 + seed) * 0.6 + Math.sin(t * 4.3 + seed * 2.7) * 0.3 + Math.sin(t * 9.1 + seed * 5.1) * 0.1
const mix = (a: number, b: number, k: number) => a + (b - a) * k

/** Runs the welcome film: moves the camera through its shots, lights the indoor ones, and keeps the city at night. */
export default function IntroDirector({ reducedMotion }: { reducedMotion: boolean }) {
  const playing = useAura((s) => s.phase === 'opening')
  const hall = useRef<THREE.Group>(null)

  useEffect(() => {
    if (!playing) return
    holdNight(true)
    // With less motion there is only the closing card, over a still view of the city.
    cine.time = reducedMotion || INTRO_VIDEO ? FILM_LENGTH : 0
    cine.on = true
    return () => {
      cine.on = false
      cine.hall = false
      cine.lamp = 0
      cine.blur = 0
      cine.fireworks = 0
      holdNight(false)
    }
  }, [playing, reducedMotion])

  // Before the camera rig reads it.
  const at = useMemo(() => ({ p: new THREE.Vector3(), l: new THREE.Vector3() }), [])
  useFrame((_, dt) => {
    if (hall.current) hall.current.visible = playing && cine.hall
    if (!playing || reducedMotion) return
    cine.time += Math.min(dt, 0.1)
    const { time } = cine
    const { shot, k, index } = shotAt(time)
    const e = PACE[shot.pace ?? 'steady'](k)
    const { p, l } = at
    RAILS[index].path.getPoint(e, p)
    RAILS[index].look.getPoint(e, l)
    if (time > FILM_LENGTH) {
      // Waiting for the visitor: drift slowly from side to side, with the palace always in view.
      const t = time - FILM_LENGTH
      p.x = 7 * Math.sin(t * 0.12)
      p.y += 2.5 * (1 - Math.cos(t * 0.12))
      p.z += 6 * (1 - Math.cos(t * 0.07))
    }
    const shake = shot.shake ?? 0.012
    cine.pos = [p.x + sway(time, 1) * shake, p.y + sway(time, 2) * shake, p.z + sway(time, 3) * shake]
    const aim = shake * 0.02 * p.distanceTo(l) + shake
    cine.look = [l.x + sway(time, 4) * aim, l.y + sway(time, 5) * aim, l.z]
    // Each new subject arrives with a quick pull into place.
    const cut = CUTS.find((c) => time >= c.at && time - c.at < 1)
    cine.fov = (shot.fov ? mix(shot.fov[0], shot.fov[1], e) : 50) + (cut ? 16 * Math.exp((cut.at - time) * 6) : 0)
    cine.hall = Boolean(shot.hall)
    cine.focus = p.distanceTo(l)
    cine.blur = shot.blur ?? 0
    cine.fireworks = shot.fireworks ?? 0
    cine.lamp = shot.lamp ?? 0
    if (shot.hall) cine.lampAt = [HALL_AT[0], HALL_AT[1] + 7.5, HALL_AT[2] - 5]
    else cine.lampAt = [cine.pos[0], cine.pos[1] + 1.2, cine.pos[2]]
  }, -400)

  return (
    <>
      <group ref={hall} position={HALL_AT} visible={false} userData={{ warm: true }}>
        <CinemaHall />
      </group>
      <ConcertScreen playing={playing} />
    </>
  )
}

/** Hangs over the arena's advertising screen while the film plays, and reaches higher so the band and the title leave the picture clear. */
function ConcertScreen({ playing }: { playing: boolean }) {
  const own = useMemo(() => {
    const picture = canvasTexture(1024, 736, (ctx, w, h) => {
      ctx.fillStyle = '#1a0a3a'
      ctx.fillRect(0, 0, w, h)
    })
    return { picture, screen: new THREE.MeshBasicMaterial({ map: picture }), plane: new THREE.PlaneGeometry(13.04, 9.37) }
  }, [])
  useDisposeOnUnmount(own)
  const [ready, setReady] = useState(false)
  useEffect(() => drawCollage(own.picture, CONCERT_SCREEN, () => setReady(true)), [own])
  const events = getCategory('events')
  return (
    <mesh
      geometry={own.plane}
      material={own.screen}
      position={shopLocalToWorld(events, [-17.5, 7.62, -22])}
      rotation-y={events.facing + Math.PI / 2}
      visible={playing && ready}
      raycast={() => undefined}
    />
  )
}

/** A small auditorium built only for the film: curved rows facing a glowing picture. */
function CinemaHall() {
  // An upright phone sees only the middle of a wide screen, so it gets a square one.
  const tall = useMemo(() => window.innerHeight > window.innerWidth, [])
  const own = useMemo(() => {
    const [wide, high] = tall ? [8.4, 8.4] : [16.12, 6.8]
    const picture = canvasTexture(tall ? 1024 : 2048, tall ? 1024 : 872, (ctx, width, height) => {
      ctx.scale(2, 2)
      const [w, h] = [width / 2, height / 2]
      const g = ctx.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, '#1b0a57')
      g.addColorStop(0.55, '#b8358f')
      g.addColorStop(1, '#ffb35c')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#ffe9b0'
      ctx.beginPath()
      ctx.arc(w * 0.5, h * 0.62, 86, 0, Math.PI * 2)
      ctx.fill()
      // A palace and its lake.
      ctx.fillStyle = '#2a0d45'
      ctx.fillRect(w * 0.28, h * 0.62, w * 0.44, h * 0.16)
      for (const [x, r] of [[0.5, 46], [0.38, 26], [0.62, 26], [0.3, 18], [0.7, 18]]) {
        ctx.beginPath()
        ctx.ellipse(w * x, h * 0.63, r, r * 1.35, 0, Math.PI, 0)
        ctx.fill()
        ctx.fillRect(w * x - 2, h * 0.63 - r * 1.7, 4, r)
      }
      ctx.fillStyle = 'rgba(42,13,69,0.75)'
      ctx.fillRect(0, h * 0.78, w, h * 0.22)
      ctx.fillStyle = 'rgba(255,210,150,0.5)'
      for (let k = 0; k < 14; k++) ctx.fillRect(w * 0.4 + ((k * 53) % 200), h * 0.8 + k * 5, 60 - k * 2, 2)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
    })
    // Padded back with a headrest, cushion, arms and a cup holder.
    const pad = (w: number, h: number, d: number, r: number) => {
      const g = new RoundedBoxGeometry(w, h, d, 2, r)
      g.deleteAttribute('uv')
      return g
    }
    const seat = mergeGeometries([
      pad(0.62, 0.74, 0.2, 0.08).rotateX(0.16).translate(0, 0.84, 0.24),
      pad(0.46, 0.22, 0.14, 0.06).rotateX(0.16).translate(0, 1.18, 0.24),
      pad(0.56, 0.2, 0.6, 0.08).translate(0, 0.46, -0.06),
    ])
    return {
      picture,
      screen: new THREE.MeshBasicMaterial({ map: picture, color: new THREE.Color(1.5, 1.5, 1.5) }),
      screenGeo: new THREE.CylinderGeometry(26, 26, high, 40, 1, true, Math.PI - wide / 52, wide / 26).scale(-1, 1, 1).translate(0, 0, 26),
      seat,
      base: mergeGeometries([
        ...[-0.36, 0.36].map((x) => pad(0.1, 0.09, 0.6, 0.035).translate(x, 0.68, -0.02)),
        ...[-0.36, 0.36].map((x) => pad(0.07, 0.62, 0.3, 0.03).translate(x, 0.33, 0.06)),
      ]),
      frame: new THREE.MeshStandardMaterial({ color: '#1b1622', roughness: 0.5 }),
      /** Heads and shoulders of people already seated, dark against the picture. */
      guest: mergeGeometries([
        new THREE.SphereGeometry(0.125, 12, 9).scale(0.92, 1.12, 1).translate(0, 1.36, -0.02),
        new THREE.SphereGeometry(0.138, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.6).rotateX(0.4).translate(0, 1.39, 0.005),
        new THREE.CapsuleGeometry(0.17, 0.3, 3, 10).scale(1.3, 1, 0.72).translate(0, 0.94, -0.02),
      ]),
      clothes: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
      beam: new THREE.ShaderMaterial({
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 vUv; void main() { gl_FragColor = vec4(vec3(0.75, 0.62, 1.0) * 0.1 * pow(1.0 - vUv.y * 0.85, 2.0) * smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x), 1.0); }',
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
      // Light from the projector: wide and flat at the screen, a point at the back wall.
      beamGeo: new THREE.CylinderGeometry(6.6, 0.15, 28, 4, 1, true).rotateY(Math.PI / 4).scale(1, 1, 0.48).rotateX(-Math.PI / 2),
      cloth: new THREE.MeshStandardMaterial({ color: '#a82c50', roughness: 0.8, emissive: '#5c1030', emissiveIntensity: 0.35 }),
      step: new THREE.MeshStandardMaterial({ color: '#3a2450', roughness: 0.95, emissive: '#24103c', emissiveIntensity: 0.35 }),
      box: new THREE.BoxGeometry(1, 1, 1),
      led: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.3, 0.5) }),
    }
  }, [tall])
  useDisposeOnUnmount(own)
  // The sunset is only there until the pictures are in. White lettering needs less light than it did.
  useEffect(() => drawCollage(own.picture, tall ? MOVIE_SCREEN_TALL : MOVIE_SCREEN, () => own.screen.color.setScalar(1.05)), [own, tall])
  const data = useMemo(() => {
    const seats: THREE.Matrix4[] = []
    const steps: THREE.Matrix4[] = []
    const strips: THREE.Matrix4[] = []
    const guests: THREE.Matrix4[] = []
    const wear: string[] = []
    const rand = seededRandom(70)
    for (let r = 0; r < 11; r++) {
      const z = -5 + r * 1.75
      const y = r * 0.42
      steps.push(mat4([0, y / 2 - 0.2, z + 0.4], 0, [26, y + 0.4, 1.75]))
      for (const s of [-1, 1]) strips.push(mat4([s * 1.05, y + 0.03, z - 0.44], 0, [0.9, 0.05, 0.05]))
      for (let k = -15; k <= 15; k++) {
        if (Math.abs(k) < 2) continue
        const x = k * 0.78
        // Rows curve gently round the screen.
        seats.push(mat4([x, y, z - x * x * 0.012], -x * 0.02))
        if (r > 8 || rand() > 0.52) continue
        guests.push(mat4([x, y, z - x * x * 0.012], -x * 0.02 + (rand() - 0.5) * 0.3, 0.94 + rand() * 0.1))
        wear.push(['#4a3550', '#31445e', '#5c3038', '#2f4a44', '#57482c'][Math.floor(rand() * 5)])
      }
    }
    return { seats, steps, strips, guests, wear }
  }, [])
  return (
    <>
      <mesh geometry={own.screenGeo} material={own.screen} position={[0, 5, -16]} />
      <Instances geometry={own.seat} material={own.cloth} matrices={data.seats} shadows={false} />
      <Instances geometry={own.base} material={own.frame} matrices={data.seats} shadows={false} />
      <Instances geometry={own.guest} material={own.clothes} matrices={data.guests} colors={data.wear} shadows={false} />
      <mesh geometry={own.beamGeo} material={own.beam} position={[0, 7, -2]} rotation-x={-0.1} />
      <Instances geometry={own.box} material={own.step} matrices={data.steps} shadows={false} />
      <Instances geometry={own.box} material={own.led} matrices={data.strips} shadows={false} />
      <mesh position={[0, -0.3, -8]} scale={[34, 0.1, 30]} geometry={own.box} material={own.step} />
      <mesh position={[0, 11, 2]} scale={[34, 0.2, 46]} geometry={own.box} material={own.step} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 13.5, 5, 2]} scale={[0.4, 12, 46]} geometry={own.box} material={own.step} />
          {[-10, -4, 2, 8].map((z) => (
            <mesh key={z} position={[s * 13.2, 5.6, z]} scale={[0.1, 4.6, 0.12]} geometry={own.box} material={own.led} />
          ))}
        </group>
      ))}
      <mesh position={[0, 5, -16.6]} scale={[34, 14, 0.3]} geometry={own.box} material={own.step} />
    </>
  )
}
