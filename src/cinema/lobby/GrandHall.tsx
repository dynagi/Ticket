import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Movie } from '../../data/cinema/types'
import { makeReel } from '../../scene/future/reel'
import { archTube } from '../../scene/shops/cinema/arch'
import { BigScreen, flat, makeBeam, makeText, tone, useOwn } from '../world/parts'
import { makeSolid } from '../world/solid'
import { useGallery } from './gallery'
import { hall, useHall, type Look } from './hall'
import { ARCHES, wallPlay } from './walls'

// The hall, in metres: you stand near z = 0 and look down -z, under a long vault of glass with the
// night sky behind it. Everything paints its own light, so it stays cheap to draw.
export const HALL = { r: 13, back: -44, front: 16 }
const LENGTH = HALL.front - HALL.back
const MID = (HALL.front + HALL.back) / 2

/** Each section lights the hall its own way: deep shade, glow, accent, and how many stars are out. */
export const LOOKS: Record<Look, { base: string; glow: string; accent: string; stars: number }> = {
  featured: { base: '#170b3d', glow: '#7a4dff', accent: '#ffc83d', stars: 0.5 },
  trending: { base: '#2a0a33', glow: '#ff4fa0', accent: '#ffb547', stars: 0.3 },
  now: { base: '#0b1442', glow: '#3f7bff', accent: '#3ee6d2', stars: 0.5 },
  soon: { base: '#070c2b', glow: '#6d5cff', accent: '#cfe4ff', stars: 1 },
}

/** Shared by every part of the hall, so it changes colour as one. */
export const light = {
  uBase: { value: tone(LOOKS.featured.base) },
  uGlow: { value: tone(LOOKS.featured.glow) },
  uAccent: { value: tone(LOOKS.featured.accent) },
  uStars: { value: 0.5 },
  uTime: { value: 0 },
  /** 0 in the dark, 1 with the lights up. */
  uLamp: { value: 0 },
}
/** Over the poster gallery the floor turns to glass, with films playing beneath it: 0 a black mirror, 1 clear. */
export const glass = { uSee: { value: 0 } }
/** The film on show colours the hall a little, and the lights dip while one poster makes way for the next. */
export const mood = { dim: 0, tint: null as THREE.Vector3 | null }

const GOALS = Object.fromEntries(Object.entries(LOOKS).map(([k, v]) => [k, { base: tone(v.base), glow: tone(v.glow), accent: tone(v.accent), stars: v.stars }])) as Record<Look, { base: THREE.Vector3; glow: THREE.Vector3; accent: THREE.Vector3; stars: number }>

export const worldVertex = /* glsl */ `
  varying vec3 vP; varying vec2 vUv;
  void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`

/** The vault's light at a point on it, in linear colour. `soft` blurs it, for the reflection in the floor. */
export const HALL_LIGHT = /* glsl */ `
  uniform vec3 uBase, uGlow, uAccent;
  uniform float uTime, uStars, uLamp;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  /** A thin line at every whole number. */
  float seam(float v, float wide, float soft) {
    float w = fwidth(v);
    float far = smoothstep(0.7, 0.2, w);
    return (1.0 - smoothstep(wide, wide + w * 1.4 + soft, abs(fract(v - 0.5) - 0.5))) * far;
  }
  vec3 hallAt(vec3 p, float soft) {
    float a = atan(p.y, abs(p.x)) / 1.5708;
    float z = -p.z;
    // Night sky behind the glass, with slow curtains of light.
    vec3 c = mix(uBase * 1.25, uBase * 0.42, smoothstep(0.1, 0.95, a));
    float veil = sin(z * 0.13 + uTime * 0.16 + sin(a * 6.0 + uTime * 0.1) * 0.9) * sin(z * 0.071 - uTime * 0.11 + a * 3.4);
    c += uGlow * smoothstep(0.0, 1.0, veil) * smoothstep(0.22, 0.6, a) * 0.42;
    c += uAccent * smoothstep(0.5, 1.0, -veil) * smoothstep(0.35, 0.7, a) * 0.13;
    // Stars.
    vec2 g = vec2(z * 1.7, a * 31.0);
    vec2 cell = floor(g);
    float seed = hash(cell);
    float star = smoothstep(0.16 + soft, 0.0, length(fract(g) - 0.3 - 0.4 * vec2(hash(cell + 7.0), hash(cell + 3.0))));
    c += vec3(0.9, 0.95, 1.0) * star * step(1.0 - 0.2 * uStars, seed) * smoothstep(0.4, 0.6, a) * (0.6 + 0.4 * sin(uTime * 2.0 + seed * 60.0)) * (1.0 - soft);
    // Lower down, dark panels with upright lamps between them.
    float wall = smoothstep(0.35, 0.33, a);
    float fin = seam(z / 1.75, 0.02, soft * 0.3) * smoothstep(0.02, 0.06, a);
    float run = smoothstep(0.7, 1.0, sin(z * 0.2 - uTime * 1.6) * 0.5 + 0.5);
    c = mix(c, uBase * (0.75 + 0.4 * hash(vec2(floor(z / 1.75), 1.0))), wall);
    vec3 hot = uGlow * fin * wall * (0.5 + 2.2 * run);
    // The frame that holds the glass.
    float frame = max(seam(z / 3.5, 0.016, soft * 0.2), seam(a * 9.0, 0.014, soft * 0.2)) * (1.0 - wall);
    c = mix(c, uGlow * 0.55, frame * 0.7 * (1.0 - min(1.0, soft * 2.2)));
    // Two lines of light running the length of the hall, where wall meets glass, and at the floor.
    float rail = smoothstep(0.012 + soft * 0.05, 0.0, abs(a - 0.345)) + smoothstep(0.014 + soft * 0.05, 0.0, abs(a - 0.02));
    hot += uAccent * rail * (0.55 + 1.6 * smoothstep(0.75, 1.0, fract(z * 0.035 - uTime * 0.14)));
    float deep = smoothstep(18.0, 46.0, z);
    c = mix(c, uGlow * 0.3 + uBase * 0.6, deep * 0.55);
    return (pow(max(c, 0.0), vec3(2.2)) * 1.15 + hot * hot) * uLamp;
  }`

const vaultFragment = /* glsl */ `
  varying vec3 vP;
  ${HALL_LIGHT}
  void main() {
    gl_FragColor = vec4(hallAt(vP, 0.0), 1.0);
    #include <colorspace_fragment>
  }`

/** Black glass: works out what each point of the floor mirrors, with no second drawing of the hall. */
const floorFragment = /* glsl */ `
  varying vec3 vP;
  uniform vec3 uFront;
  uniform float uSee;
  ${HALL_LIGHT}
  void main() {
    vec3 view = normalize(vP - cameraPosition);
    // The faintest unevenness keeps it from looking like a perfect mirror.
    vec3 up = normalize(vec3(sin(vP.x * 2.3 + vP.z * 0.7) * 0.0025, 1.0, sin(vP.z * 1.9 - vP.x) * 0.0025));
    vec3 r = reflect(view, up);
    float A = r.x * r.x + r.y * r.y;
    float B = vP.x * r.x;
    float C = vP.x * vP.x - ${(HALL.r * HALL.r).toFixed(1)};
    float t = (-B + sqrt(max(0.0, B * B - A * C))) / max(A, 1e-4);
    vec3 hit = vP + r * t;
    hit.z = max(hit.z, ${HALL.back.toFixed(1)});
    float fresnel = 0.26 + 0.74 * pow(1.0 - abs(view.y), 4.0);
    vec3 c = hallAt(hit, 0.35) * fresnel;
    vec3 base = pow(uBase, vec3(2.2)) * 0.35;
    // Large polished slabs.
    float joint = max(seam(vP.x / 5.2 + 0.5, 0.0025, 0.0), seam(vP.z / 5.2, 0.0025, 0.0));
    base += pow(uGlow, vec3(2.2)) * joint * 0.22;
    // A path of light leads down the middle, and rings spread from the film in front.
    float path = smoothstep(0.05, 0.0, abs(abs(vP.x) - 3.1));
    float chase = smoothstep(0.72, 1.0, fract(-vP.z * 0.06 - uTime * 0.22));
    base += pow(uAccent, vec3(2.2)) * path * (0.35 + chase * 1.9);
    float d = length((vP - uFront).xz);
    float ring = smoothstep(0.09, 0.0, abs(d - 2.0)) + smoothstep(0.2, 0.0, abs(d - 2.0 - mod(uTime * 0.8, 3.0))) * 0.35 * (1.0 - mod(uTime * 0.8, 3.0) / 3.0);
    base += pow(uAccent, vec3(2.2)) * ring * 0.9 + pow(uGlow, vec3(2.2)) * smoothstep(2.6, 0.0, d) * 0.5;
    // As glass over water: clear underfoot, more of a mirror further off; the path and the rings stay lit.
    float keep = clamp(path * 0.9 + ring + joint * 0.6, 0.0, 1.0);
    float clear = mix(0.16, 0.7, pow(1.0 - abs(view.y), 3.0));
    gl_FragColor = vec4(c * (1.0 - 0.5 * uSee) + base * uLamp, mix(1.0, max(clear, keep), uSee));
    #include <colorspace_fragment>
  }`

/** The row of arches down the hall; light passes from one to the next. */
function Arches() {
  const lamps = useRef<THREE.InstancedMesh>(null)
  const below = useRef<THREE.InstancedMesh>(null)
  const own = useOwn(() => ({
    body: archTube(11, 4, 12.1, 0.34),
    line: archTube(10.55, 4, 11.6, 0.055),
    stone: makeSolid('#1a0f3f', '#4a35a0', { tall: 12 }),
    lamp: new THREE.MeshBasicMaterial({ toneMapped: false }),
    mirror: new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  }))
  const at = useMemo(() => ({ m: new THREE.Matrix4(), c: new THREE.Color() }), [])
  useEffect(() => {
    ARCHES.forEach((z, i) => {
      lamps.current?.setMatrixAt(i, at.m.makeTranslation(0, 0, z + 0.36))
      below.current?.setMatrixAt(i, at.m.makeScale(1, -1, 1).setPosition(0, 0, z + 0.36))
    })
    for (const m of [lamps.current, below.current]) if (m) m.instanceMatrix.needsUpdate = true
  }, [at])
  useFrame(() => {
    const { x, y, z } = light.uAccent.value
    ARCHES.forEach((_, i) => {
      const wave = Math.max(0, Math.sin(light.uTime.value * 1.5 - i * 0.85)) ** 6
      const k = (0.75 + wave * 2.4) * light.uLamp.value
      lamps.current?.setColorAt(i, at.c.setRGB(x ** 2.2 * k, y ** 2.2 * k, z ** 2.2 * k))
      // Over the aquarium floor there is water below, not a mirror.
      below.current?.setColorAt(i, at.c.multiplyScalar(0.28 * (1 - glass.uSee.value)))
    })
    for (const m of [lamps.current, below.current]) if (m?.instanceColor) m.instanceColor.needsUpdate = true
    own.stone.uniforms.uTop.value.copy(light.uGlow.value).multiplyScalar(0.42 * light.uLamp.value)
    own.stone.uniforms.uLow.value.copy(light.uBase.value).multiplyScalar(0.8 * light.uLamp.value)
  })
  return (
    <group>
      {ARCHES.map((z) => (
        <mesh key={z} position-z={z} geometry={own.body} material={own.stone} />
      ))}
      <instancedMesh ref={lamps} args={[own.line, own.lamp, ARCHES.length]} frustumCulled={false} />
      <instancedMesh ref={below} args={[own.line, own.mirror, ARCHES.length]} frustumCulled={false} renderOrder={-9} />
    </group>
  )
}

const FRAMES = 8
const REPEAT = 15.4
/** A ribbon of film, `wide` metres across, along a path through the air. */
function ribbon(points: [number, number, number][], wide: number, lean: number) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  const n = 150
  const long = curve.getLength()
  const position: number[] = []
  const uv: number[] = []
  const index: number[] = []
  const up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i <= n; i++) {
    const p = curve.getPointAt(i / n)
    const t = curve.getTangentAt(i / n)
    const side = new THREE.Vector3().crossVectors(t, up).normalize()
    const across = side.applyAxisAngle(t, Math.PI / 2 + lean + Math.sin(i * 0.05) * 0.55).multiplyScalar(wide / 2)
    position.push(p.x - across.x, p.y - across.y, p.z - across.z, p.x + across.x, p.y + across.y, p.z + across.z)
    uv.push(((i / n) * long) / REPEAT, 0, ((i / n) * long) / REPEAT, 1)
    if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

/** Two long strips of film winding through the hall, with scenes from the films running along them. */
function FilmStrips({ films }: { films: Movie[] }) {
  const own = useOwn(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 2048
    canvas.height = 232
    const map = new THREE.CanvasTexture(canvas)
    map.wrapS = THREE.RepeatWrapping
    map.anisotropy = 8
    return {
      map,
      a: ribbon([[-12.5, 2.5, 12], [-9.6, 8.6, 1], [-2, 10.7, -9], [7.6, 8.4, -18], [5, 9.6, -29], [-6, 8.2, -37], [-12, 11, -46]], 1.74, 0.35),
      b: ribbon([[12.5, 11, 10], [10.4, 5.6, -3], [9.4, 7.8, -15], [1, 10.9, -25], [-8.4, 7.4, -33], [-4, 5, -44]], 1.5, -0.4),
      film: new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        transparent: true,
        uniforms: { uMap: { value: map }, uTime: light.uTime, uLamp: light.uLamp, uGlow: light.uGlow },
        vertexShader: worldVertex,
        fragmentShader: /* glsl */ `
          varying vec3 vP; varying vec2 vUv; uniform sampler2D uMap; uniform float uTime, uLamp; uniform vec3 uGlow;
          void main() {
            vec4 t = texture2D(uMap, vec2(vUv.x - uTime * 0.022, vUv.y));
            if (t.a < 0.5) discard;
            vec3 c = pow(t.rgb, vec3(2.2));
            // Lit from behind, like film in a projector; edges catch the hall's colour.
            c = c * (gl_FrontFacing ? 0.95 : 0.6) + pow(uGlow, vec3(2.2)) * smoothstep(0.06, 0.0, min(vUv.y, 1.0 - vUv.y)) * 0.8;
            gl_FragColor = vec4(c * uLamp, smoothstep(48.0, 30.0, -vP.z));
            #include <colorspace_fragment>
          }`,
      }),
    }
  })
  const key = films.map((f) => f.id).join()
  useEffect(() => {
    const canvas = own.map.image as HTMLCanvasElement
    const c = canvas.getContext('2d')!
    const w = canvas.width / FRAMES
    const h = canvas.height
    c.clearRect(0, 0, canvas.width, h)
    c.fillStyle = '#0b0718'
    c.fillRect(0, 0, canvas.width, h)
    c.globalCompositeOperation = 'destination-out'
    for (let x = 8; x < canvas.width; x += 32) for (const y of [9, h - 25]) c.fillRect(x, y, 16, 16)
    c.globalCompositeOperation = 'source-over'
    own.map.needsUpdate = true
    let on = true
    for (let i = 0; i < FRAMES; i++) {
      const film = films[i % films.length]
      if (!film) break
      const img = new Image()
      img.onload = () => {
        if (!on) return
        const [fw, fh] = [w - 14, h - 68]
        const k = Math.max(fw / img.width, fh / img.height)
        c.drawImage(img, (img.width - fw / k) / 2, (img.height - fh / k) / 2, fw / k, fh / k, i * w + 7, 34, fw, fh)
        own.map.needsUpdate = true
      }
      img.src = film.backdropUrl
    }
    return () => {
      on = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, own])
  return (
    <>
      <mesh geometry={own.a} material={own.film} renderOrder={-3} />
      <mesh geometry={own.b} material={own.film} renderOrder={-3} />
    </>
  )
}

/** The section's name in lights, high in the hall. */
function NameInLights({ look, still }: { look: Look; still: boolean }) {
  const searching = useHall((s) => !s.key || s.key.startsWith('found'))
  const text = searching && hall.introDone ? 'RESULTS' : { featured: 'FEATURED', trending: 'TRENDING', now: 'NOW SHOWING', soon: 'COMING SOON' }[look]
  const map = useMemo(
    () =>
      makeText(1536, 300, (c, w, h) => {
        c.font = '800 190px Sora, system-ui, sans-serif'
        c.lineWidth = 5
        c.strokeStyle = '#fff'
        c.fillStyle = 'rgba(255,255,255,0.16)'
        c.fillText(text, w / 2, h / 2, w - 60)
        c.strokeText(text, w / 2, h / 2, w - 60)
      }),
    [text],
  )
  const { mat, under } = useOwn(() => ({
    mat: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }),
    under: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }),
  }))
  const lit = useRef(0)
  useEffect(() => {
    lit.current = 0
    mat.map = under.map = map
    mat.needsUpdate = under.needsUpdate = true
    return () => map.dispose()
  }, [map, mat, under])
  useFrame((_, dt) => {
    // Comes on like a neon tube: a flicker or two, then steady.
    lit.current = still ? 1 : Math.min(1, lit.current + dt * 0.9)
    const l = lit.current
    const on = l < 0.3 ? 0 : l < 0.75 ? (Math.sin(l * 90) > 0.1 ? 0.8 : 0.15) : 1
    const { x, y, z } = light.uAccent.value
    const k = on * 1.7 * light.uLamp.value
    mat.color.setRGB(x ** 2.2 * k, y ** 2.2 * k, z ** 2.2 * k)
    under.color.copy(mat.color).multiplyScalar(0.16 * (1 - glass.uSee.value))
  })
  return (
    <>
      <mesh position={[0, 10.5, -17]} material={mat} renderOrder={-2}>
        <planeGeometry args={[11, 2.15]} />
      </mesh>
      <mesh position={[0, -10.5, -17]} scale-y={-1} material={under} renderOrder={-9}>
        <planeGeometry args={[11, 2.15]} />
      </mesh>
    </>
  )
}

/** Where the moving lights hang, and how they swing. */
const LAMPS = [
  { x: -6, z: -6, swing: 0.45, pace: 0.5 },
  { x: 6, z: -6, swing: -0.45, pace: 0.43 },
  { x: -8, z: -16, swing: 0.5, pace: 0.37 },
  { x: 8, z: -16, swing: -0.5, pace: 0.55 },
  { x: -5, z: -28, swing: 0.35, pace: 0.61 },
  { x: 5, z: -28, swing: -0.35, pace: 0.47 },
]

function Beams({ few, still }: { few: boolean; still: boolean }) {
  const group = useRef<THREE.Group>(null)
  const own = useOwn(() => ({
    glow: makeBeam('#7a4dff', 0.34),
    accent: makeBeam('#ffc83d', 0.2),
    projector: makeBeam('#e9e2ff', 0.2),
    cone: new THREE.CylinderGeometry(0.12, 1.5, 12, 28, 1, true).translate(0, -6, 0),
    // From the projection window behind you to the great screen.
    throw: new THREE.CylinderGeometry(0.15, 7.5, 54, 4, 1, true).rotateY(Math.PI / 4).scale(1, 1, 0.5).translate(0, -27, 0).rotateX(Math.PI / 2),
  }))
  useFrame(() => {
    own.glow.uniforms.uColor.value.copy(light.uGlow.value)
    own.accent.uniforms.uColor.value.copy(light.uAccent.value)
    own.glow.uniforms.uPower.value = 0.34 * light.uLamp.value
    own.accent.uniforms.uPower.value = 0.2 * light.uLamp.value
    const t = light.uTime.value
    own.projector.uniforms.uPower.value = (0.13 + 0.03 * Math.sin(t * 23) * Math.sin(t * 7.3)) * light.uLamp.value
    if (still) return
    group.current?.children.forEach((o, i) => {
      const l = LAMPS[i]
      o.rotation.z = l.swing + Math.sin(t * l.pace + i) * 0.32
      o.rotation.x = Math.sin(t * l.pace * 0.7 + i * 2) * 0.25
    })
  })
  return (
    <>
      <group ref={group}>
        {LAMPS.slice(0, few ? 2 : 6).map((l, i) => (
          <mesh key={l.x + l.z * 100} position={[l.x, 11.2, l.z]} rotation-z={l.swing} geometry={own.cone} material={i % 3 ? own.glow : own.accent} renderOrder={4} />
        ))}
      </group>
      <mesh position={[0, 10.2, 13]} rotation-x={0.075} geometry={own.throw} material={own.projector} renderOrder={4} />
    </>
  )
}

/** The end of the hall: a great curved screen between two turning reels, and two more screens on the side walls. All show the film on stage. */
function Screens({ still, few }: { still: boolean; few: boolean }) {
  const shown = useHall((s) => s.films[s.at])
  // Over the poster gallery, once the posters are in, the main wall plays its own featured film,
  // and the side screens give way to the trailer walls.
  const feature = useGallery((s) => (s.on && s.phase === 'done' ? s.feature : null))
  const gallery = useGallery((s) => s.on)
  const front = feature ?? shown
  const reels = useRef<THREE.Group>(null)
  const own = useOwn(() => ({
    reel: makeReel(),
    gold: makeSolid('#8a5a10', '#ffd778', { tall: 12 }),
    edge: flat('#ffc83d'),
    end: new THREE.ShaderMaterial({
      uniforms: light,
      vertexShader: worldVertex,
      fragmentShader: /* glsl */ `
        varying vec3 vP; uniform vec3 uBase, uGlow; uniform float uLamp;
        void main() {
          float d = length(vP.xy - vec2(0.0, 5.5)) / 13.0;
          gl_FragColor = vec4(pow(mix(uGlow * 0.55, uBase * 0.8, smoothstep(0.2, 1.0, d)), vec3(2.2)) * uLamp, 1.0);
          #include <colorspace_fragment>
        }`,
      side: THREE.DoubleSide,
    }),
  }))
  useFrame((_, dt) => {
    if (!still) reels.current?.children.forEach((r, i) => (r.rotation.z += dt * (i ? -0.25 : 0.25)))
    own.edge.color.setRGB(...light.uAccent.value.toArray().map((v) => v ** 2.2 * 1.6 * light.uLamp.value) as [number, number, number])
  })
  return (
    <>
      {[HALL.back, HALL.front].map((z) => (
        <mesh key={z} position={[0, 0, z]} material={own.end}>
          <circleGeometry args={[HALL.r, 48, 0, Math.PI]} />
        </mesh>
      ))}
      <BigScreen url={front?.backdropUrl ?? null} size={[15, 7.2]} bend={1.6} melt={0.012} position={[0, 4.6, HALL.back + 2]} clip={feature?.screenClip ?? null} rank={() => wallPlay.ranks.get('main') ?? Infinity} still={still} />
      <group position={[0, -4.6, HALL.back + 2]} scale-y={-1}>
        <BigScreen url={front?.backdropUrl ?? null} size={[15, 7.2]} bend={1.6} melt={0.3} order={-9} still={still} />
      </group>
      {[0.85, 8.35].map((y) => (
        <mesh key={y} position={[0, y, HALL.back + 2.6]} material={own.edge}>
          <boxGeometry args={[14.6, 0.08, 0.08]} />
        </mesh>
      ))}
      <group ref={reels}>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 9.6, 4.4, HALL.back + 2.6]} scale={0.42} geometry={own.reel} material={own.gold} />
        ))}
      </group>
      {!few &&
        !gallery &&
        [-1, 1].map((s) => (
          <group key={s} position={[s * 10.4, 4.1, -14.5]} rotation-y={-s * 1.05}>
            <BigScreen url={front?.backdropUrl ?? null} size={[7.6, 4]} bend={0.5} melt={0.02} level={0.45} still={still} />
            {[-2.1, 2.1].map((y) => (
              <mesh key={y} position={[0, y, 0.2]} material={own.edge}>
                <boxGeometry args={[7.2, 0.05, 0.05]} />
              </mesh>
            ))}
          </group>
        ))}
    </>
  )
}

/** Everything in the lobby except the posters. */
export default function GrandHall({ still, desktop }: { still: boolean; desktop: boolean }) {
  const look = useHall((s) => s.look)
  const films = useHall((s) => s.films)
  const scene = useThree((s) => s.scene)
  const own = useOwn(() => ({
    floor: new THREE.ShaderMaterial({ vertexShader: worldVertex, fragmentShader: floorFragment, depthWrite: false, transparent: true, uniforms: { ...light, ...glass, uFront: { value: new THREE.Vector3(0, 0, -5.1) } } }),
    vault: new THREE.ShaderMaterial({ vertexShader: worldVertex, fragmentShader: vaultFragment, side: THREE.BackSide, uniforms: light }),
  }))
  const lamp = useRef(0)
  const warm = useMemo(() => new THREE.Vector3(), [])
  // The lights come up as you walk in.
  useEffect(() => {
    lamp.current = hall.introDone || still ? 1 : 0
  }, [still])
  useFrame(({ clock }, dt) => {
    light.uTime.value = still ? 0 : clock.elapsedTime
    lamp.current = Math.min(1, lamp.current + dt * 0.55)
    light.uLamp.value = lamp.current * (1 - 0.42 * mood.dim)
    const goal = GOALS[look]
    const k = still ? 1 : Math.min(1, dt * 2.2)
    light.uBase.value.lerp(goal.base, k)
    light.uGlow.value.lerp(mood.tint ? warm.copy(goal.glow).lerp(mood.tint, 0.3) : goal.glow, k)
    light.uAccent.value.lerp(goal.accent, k)
    light.uStars.value += (goal.stars - light.uStars.value) * k
    if (scene.background instanceof THREE.Color) scene.background.setRGB(...(light.uBase.value.toArray().map((v) => (v * 0.5) ** 2.2) as [number, number, number]))
  })
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, MID]} material={own.floor} renderOrder={-10}>
        <planeGeometry args={[HALL.r * 2, LENGTH]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, MID]} material={own.vault}>
        <cylinderGeometry args={[HALL.r, HALL.r, LENGTH, 72, 1, true, Math.PI / 2, Math.PI]} />
      </mesh>
      <Arches />
      <NameInLights look={look} still={still} />
      <Beams few={!desktop} still={still} />
      {films.length > 0 && (
        <>
          <FilmStrips films={films} />
          <Screens still={still} few={!desktop} />
        </>
      )}
    </>
  )
}
