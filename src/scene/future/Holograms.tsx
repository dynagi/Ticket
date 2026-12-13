import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { HOLOGRAM } from '../../city/future'
import { PALACE_Z } from '../../city/plan'
import { CATEGORIES, shopLocalToWorld, type CategoryId, type Vec3 } from '../../data/categories'
import { dayLive } from '../../store/useDayNight'
import { useFrame } from '../cityFrame'
import { FAR_BODIES, makeAirliner, makeCoach } from '../life/vehicles'
import { useDisposeOnUnmount } from '../utils'

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)

/** Only the shape matters to a hologram: everything but position and normal goes. */
function shape(parts: THREE.BufferGeometry[]) {
  const bare = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
    return g
  })
  return mergeGeometries(bare).center()
}

/** A film reel: two faces with holes, round a drum. */
function makeReel() {
  const face = new THREE.Shape().absarc(0, 0, 4.6, 0, Math.PI * 2, false)
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2
    face.holes.push(new THREE.Path().absarc(Math.cos(a) * 2.7, Math.sin(a) * 2.7, 1.15, 0, Math.PI * 2, true))
  }
  face.holes.push(new THREE.Path().absarc(0, 0, 0.55, 0, Math.PI * 2, true))
  const side = (z: number) => new THREE.ExtrudeGeometry(face, { depth: 0.25, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, z)
  return shape([side(-0.95), side(0.7), new THREE.CylinderGeometry(1.3, 1.3, 1.5, 24, 1, true).rotateX(Math.PI / 2)])
}

/** An opening lotus: three rings of cupped petals. */
function makeLotus() {
  const parts: THREE.BufferGeometry[] = []
  for (const [n, lean, size, off] of [[8, 0.35, 1, 0], [10, 0.85, 1.1, 0.3], [12, 1.25, 1.15, 0]]) {
    for (let k = 0; k < n; k++) {
      const g = new THREE.SphereGeometry(1, 10, 8).scale(0.95, 2.6, 0.22)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const t = (p.getY(i) + 2.6) / 5.2
        p.setX(i, p.getX(i) * (1 - 0.75 * t ** 3))
        p.setZ(i, p.getZ(i) - 0.9 * t * t)
      }
      g.computeVertexNormals()
      parts.push(g.translate(0, 2.6, 0.5).scale(size, size, size).rotateX(lean).rotateY(((k + off) / n) * Math.PI * 2))
    }
  }
  return shape(parts).scale(1.9, 1.9, 1.9)
}

/** One large, simple object for each kind of booking, about ten metres across. */
const SHAPES: Record<CategoryId, () => THREE.BufferGeometry> = {
  flights: () => shape([makeAirliner('#fff')]).scale(0.6, 0.6, 0.6),
  trains: () => shape([makeCoach('#fff', true)]).scale(0.85, 0.85, 0.85),
  buses: () => shape([FAR_BODIES.bus()]).scale(1.35, 1.35, 1.35),
  movies: makeReel,
  // A bed, with its headboard and pillows.
  hotels: () =>
    shape([
      box(6.4, 1.1, 8),
      box(6.8, 4, 0.5, 0, 1.2, -4.1),
      box(6.6, 0.7, 5.4, 0, 0.9, 1.4),
      ...[-1.6, 1.6].map((x) => box(2.5, 0.7, 1.5, x, 0.95, -2.8)),
      ...[-2.9, 2.9].flatMap((x) => [-3.6, 3.6].map((z) => box(0.4, 1.2, 0.4, x, -1.1, z))),
    ]).scale(1.2, 1.2, 1.2),
  // A singer's microphone.
  events: () =>
    shape([
      new THREE.SphereGeometry(1.9, 22, 14).translate(0, 3.6, 0),
      new THREE.TorusGeometry(1.75, 0.28, 8, 30).rotateX(Math.PI / 2).translate(0, 2.6, 0),
      new THREE.CylinderGeometry(1.35, 0.75, 7, 22).translate(0, -1.1, 0),
      ...[0, 1, 2].map((k) => new THREE.TorusGeometry(1.94, 0.07, 5, 34).rotateY((k * Math.PI) / 3).translate(0, 3.6, 0)),
    ]).rotateZ(-0.5),
}

/** A slowly turning hologram over each of the six landmarks in its own colour, and a lotus over the palace. */
export default function Holograms() {
  const group = useRef<THREE.Group>(null)
  const own = useMemo(() => {
    const uniforms = { uTime: { value: 0 }, uGlow: { value: 0 } }
    const material = (color: string) =>
      new THREE.ShaderMaterial({
        uniforms: { ...uniforms, uColor: { value: new THREE.Color(color) } },
        vertexShader: `
          uniform float uTime;
          varying vec3 vN;
          varying vec3 vV;
          varying vec3 vW;
          void main() {
            vec4 w = modelMatrix * vec4(position, 1.0);
            // Now and then the picture slips sideways for a moment.
            float slip = step(0.985, fract(sin(floor(uTime * 9.0) * 12.7) * 43.7)) * step(0.4, fract(w.y * 0.31 + uTime));
            w.x += slip * 0.5;
            vW = w.xyz;
            vec4 v = viewMatrix * w;
            vN = normalize(normalMatrix * normal);
            vV = normalize(-v.xyz);
            gl_Position = projectionMatrix * v;
          }`,
        fragmentShader: `
          uniform float uTime;
          uniform float uGlow;
          uniform vec3 uColor;
          varying vec3 vN;
          varying vec3 vV;
          varying vec3 vW;
          void main() {
            float rim = pow(1.0 - min(1.0, abs(dot(normalize(vN), vV))), 1.6);
            float lines = mix(0.78 + 0.22 * sin(vW.y * 24.0 - uTime * 4.0), 0.78, smoothstep(0.06, 0.2, fwidth(vW.y)));
            float sweep = smoothstep(0.9, 1.0, fract(vW.y * 0.07 - uTime * 0.25));
            float a = (0.22 + rim * 0.85 + sweep * 0.35) * lines;
            vec3 c = mix(uColor, vec3(1.0), rim * 0.35);
            // By night pure light; by day it also covers some of the bright sky behind, or it would vanish.
            gl_FragColor = vec4(c * a * (0.5 + uGlow * 0.8), min(1.0, a * 1.1) * 0.75 * (1.0 - uGlow));
          }`,
        transparent: true,
        depthWrite: false,
        premultipliedAlpha: true,
      })
    const list: { id: string; at: Vec3; geometry: THREE.BufferGeometry; material: THREE.ShaderMaterial }[] = CATEGORIES.map((c) => {
      const [y, forward] = HOLOGRAM[c.id]
      const [x, , z] = shopLocalToWorld(c, [0, 0, forward])
      return { id: c.id, at: [x, y, z], geometry: SHAPES[c.id](), material: material(c.glow) }
    })
    list.push({ id: 'lotus', at: [0, 40, PALACE_Z], geometry: makeLotus(), material: material('#ff7fb8') })
    return { uniforms, list }
  }, [])
  useDisposeOnUnmount(Object.fromEntries(own.list.flatMap((h) => [[`${h.id}-shape`, h.geometry], [`${h.id}-light`, h.material]])))
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    own.uniforms.uTime.value = t
    own.uniforms.uGlow.value = dayLive.glow
    group.current?.children.forEach((o, i) => {
      o.rotation.y = t * 0.28 + i
      o.position.y = own.list[i].at[1] + Math.sin(t * 0.6 + i * 1.7) * 0.6
    })
  })
  return (
    <group ref={group}>
      {own.list.map((h) => (
        <mesh key={h.id} geometry={h.geometry} material={h.material} position={h.at} renderOrder={3} raycast={() => undefined} />
      ))}
    </group>
  )
}
