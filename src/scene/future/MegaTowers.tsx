import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MEGA, RING } from '../../city/future'
import { dayLive } from '../../store/useDayNight'
import { useFrame } from '../cityFrame'
import { useDisposeOnUnmount } from '../utils'

/** Skin lofted over any outline: `at` gives the radius and turn at a height (0–1) and angle. uv is in metres, for the windows. */
function loft(h: number, rows: number, sides: number, at: (t: number, a: number) => { r: number; turn: number }) {
  const position: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= sides; i++) {
      const t = j / rows
      const a = (i / sides) * Math.PI * 2
      const { r, turn } = at(t, a)
      position.push(Math.sin(a + turn) * r, t * h, Math.cos(a + turn) * r)
      uv.push((i / sides) * 88, t * h)
    }
  const w = sides + 1
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < sides; i++) index.push(j * w + i, j * w + i + 1, (j + 1) * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
/** A square with round corners, as a radius for each angle. */
const square = (a: number) => (Math.abs(Math.cos(a)) ** 6 + Math.abs(Math.sin(a)) ** 6) ** (-1 / 6)
const tinted = (g: THREE.BufferGeometry, color: string) => {
  const c = new THREE.Color(color).toArray()
  g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: g.attributes.position.count * 3 }, (_, i) => c[i % 3]), 3))
  return g
}
/** uv in metres, from how far round and how far along the shape goes. */
const inMetres = (g: THREE.BufferGeometry, u: number, v: number) => {
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v)
  return g
}
const fuse = (list: THREE.BufferGeometry[]) => {
  const out = mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)))
  list.forEach((g) => g.dispose())
  return out
}

/** Every mega-tower and the ring, as one skin with windows and one set of light lines. */
function makeShapes() {
  const skins: THREE.BufferGeometry[] = []
  const lines: THREE.BufferGeometry[] = []
  const hoop = (r: number, y: number, thick: number) => new THREE.TorusGeometry(r, thick, 5, 48).rotateX(Math.PI / 2).translate(0, y, 0)
  for (const m of MEGA) {
    const skin = (g: THREE.BufferGeometry, color: string) => skins.push(tinted(g.translate(m.x, 0, m.z), color))
    const line = (g: THREE.BufferGeometry) => lines.push(tinted(g.translate(m.x, 0, m.z), m.tint))
    if (m.kind === 'twist') {
      const at = (t: number, a: number) => ({ r: m.r * square(a) * (1 - 0.42 * t * t), turn: t * 2.5 })
      skin(loft(m.h, 72, 48, at), '#b9cbe0')
      // Light runs up each twisting corner.
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2
        const points = Array.from({ length: 40 }, (_, j) => {
          const { r, turn } = at(j / 39, a)
          return new THREE.Vector3(Math.sin(a + turn) * (r + 0.1), (j / 39) * m.h, Math.cos(a + turn) * (r + 0.1))
        })
        line(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 70, 0.42, 5))
      }
      line(new THREE.CylinderGeometry(0.1, 0.7, 26, 6).translate(0, m.h + 13, 0))
    } else if (m.kind === 'spire') {
      const at = (t: number, a: number) => ({ r: m.r * ((1 - t) ** 1.7 * 0.92 + 0.045 + 0.1 * Math.sin(Math.min(1, t * 1.15) * Math.PI)) * (1 + 0.06 * Math.cos(a * 6)), turn: 0 })
      skin(loft(m.h, 64, 48, at), '#dfe8f3')
      for (const t of [0.24, 0.4, 0.54]) line(hoop(at(t, 0).r + 0.5, t * m.h, 0.3))
    } else {
      // Broad floors stacked on a slim core, each one a hanging garden.
      skin(loft(m.h, 4, 24, () => ({ r: m.r * 0.42, turn: 0 })), '#cfd9e6')
      const n = Math.round(m.h / 17)
      for (let k = 0; k < n; k++) {
        const r = m.r * (0.82 + 0.36 * Math.sin(k * 1.7)) * (1 - (0.3 * k) / n)
        const y = 9 + (k * (m.h - 12)) / n
        const profile = [[0, 0], [r * 0.55, 0.2], [r, 3], [r * 1.02, 4], [r * 1.02, 8.4], [r * 0.96, 9], [0, 9.05]]
        skin(inMetres(new THREE.LatheGeometry(profile.map(([x, v]) => new THREE.Vector2(x, v)), 40), r * 6.28, 20).translate(0, y, 0), '#e6edf5')
        skin(new THREE.CylinderGeometry(r * 0.9, r * 0.94, 1.1, 24).translate(0, y + 9.4, 0), '#4c8a3e')
        line(hoop(r * 1.03, y + 3.4, 0.28))
      }
      line(new THREE.CylinderGeometry(0.15, 0.6, 18, 6).translate(0, m.h + 9, 0))
    }
  }
  // The ring: a street of homes bent into a circle, standing on two feet.
  const { x, y, z, radius, tube } = RING
  skins.push(tinted(inMetres(new THREE.TorusGeometry(radius, tube, 14, 120), radius * 6.28, tube * 6.28).scale(1, 1, 0.72).translate(x, y, z), '#dbe5f0'))
  for (const s of [1, -1]) {
    skins.push(tinted(loft(44, 8, 24, (t) => ({ r: 9 - 3.4 * t, turn: 0 })).translate(x + s * 34, 0, z), '#dbe5f0'))
    lines.push(tinted(new THREE.TorusGeometry(radius - tube + 0.2, 0.5, 6, 140).translate(x, y, z + s * 1.6), '#ffb547'))
    lines.push(tinted(new THREE.TorusGeometry(radius + tube * 0.72, 0.4, 6, 140).translate(x, y, z + s * 4.4), '#3ee6d2'))
  }
  // A wheel of light turning slowly inside it.
  const spokes: THREE.BufferGeometry[] = []
  for (let k = 0; k < 24; k++) spokes.push(new THREE.PlaneGeometry(1.1, 20).translate(0, 41, 0).rotateZ((k / 24) * Math.PI * 2))
  spokes.push(new THREE.RingGeometry(30, 31, 96), new THREE.RingGeometry(51, 51.8, 96), new THREE.RingGeometry(26.5, 27, 96))
  return { skins: fuse(skins), lines: fuse(lines), spokes: fuse(spokes) }
}

function makeMaterials() {
  const uniforms = { uGlow: { value: 0 }, uTime: { value: 0 } }
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.5, side: THREE.DoubleSide })
  skin.customProgramCacheKey = () => 'mega'
  skin.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPlace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = uv;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vPlace;
        uniform float uGlow;
        vec3 mLight;
        float mHash(vec2 p) { return fract(sin(dot(p, vec2(41.7, 289.3))) * 43758.5453); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        mLight = vec3(0.0);
        // Gardens are green, and have no windows.
        if (vColor.g < vColor.r * 1.5) {
          vec2 p = vPlace / vec2(2.6, 3.4);
          vec2 cell = floor(p);
          vec2 q = fract(p);
          vec2 w = fwidth(p);
          float px = clamp(max(w.x, w.y), 0.001, 4.0);
          float pane = smoothstep(0.1, 0.1 + px, q.x) * smoothstep(0.1, 0.1 + px, 1.0 - q.x) * smoothstep(0.2, 0.2 + px, q.y) * smoothstep(0.06, 0.06 + px, 1.0 - q.y);
          // From far off single windows melt into an even glow.
          float melt = smoothstep(0.5, 1.3, px);
          pane = mix(pane, 0.55, melt);
          diffuseColor.rgb *= mix(1.0, 0.34, pane);
          float on = mix(step(0.56, mHash(cell)), 0.44, melt);
          vec3 tone = mix(vec3(1.0, 0.78, 0.5), vec3(0.55, 0.85, 1.0), step(0.5, mHash(cell.yx + 3.0)));
          mLight = tone * on * pane * 0.95;
        }`,
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += mLight * uGlow;')
  }
  const light = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute vec3 color;
      varying vec3 vC;
      varying vec3 vW;
      varying float vDeep;
      void main() {
        vC = color;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vec4 v = viewMatrix * w;
        vDeep = -v.z;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      uniform float uGlow;
      uniform float uTime;
      varying vec3 vC;
      varying vec3 vW;
      varying float vDeep;
      void main() {
        // Pulses of light climb without end.
        float pulse = pow(fract(vW.y / 70.0 - uTime * 0.22 + vW.x * 0.004), 7.0);
        vec3 c = vC * (0.5 + uGlow * (1.1 + 3.2 * pulse)) + vec3(0.8) * pulse * uGlow;
        gl_FragColor = vec4(c * (1.0 - 0.45 * smoothstep(300.0, 900.0, vDeep)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const wheel = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  return { uniforms, skin, light, wheel }
}

/** Rings that hang in the air round the two spires. */
const HALOS = MEGA.filter((m) => m.kind === 'spire').flatMap((m) => [0.3, 0.47, 0.66].map((t, i) => ({ x: m.x, y: m.h * t, z: m.z, size: m.r * (2.1 - i * 0.42), tint: m.tint })))
const ignore = () => undefined

/** The great ring and the towers that stand far above the rest of the city. */
export default function MegaTowers() {
  const spin = useRef<THREE.Group>(null)
  const halos = useRef<THREE.Group>(null)
  const own = useMemo(
    () => ({
      ...makeShapes(),
      ...makeMaterials(),
      halo: new THREE.TorusGeometry(1, 0.016, 6, 72).rotateX(Math.PI / 2),
      haloLight: HALOS.map((h) => new THREE.MeshBasicMaterial({ color: h.tint })),
    }),
    [],
  )
  useDisposeOnUnmount({ a: own.skins, b: own.lines, c: own.spokes, d: own.halo, e: own.skin, f: own.light, g: own.wheel, ...Object.fromEntries(own.haloLight.map((m, k) => [`halo${k}`, m])) })

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const { glow } = dayLive
    own.uniforms.uTime.value = t
    own.uniforms.uGlow.value = glow
    own.wheel.color.set('#ffb765').multiplyScalar(0.06 + glow * 0.3)
    if (spin.current) spin.current.rotation.z = t * 0.03
    halos.current?.children.forEach((o, k) => {
      o.rotation.set(0.16 * Math.sin(t * 0.22 + k), t * 0.2, 0.2 * Math.cos(t * 0.17 + k * 2))
      o.position.y = HALOS[k].y + Math.sin(t * 0.3 + k) * 3
      own.haloLight[k].color.set(HALOS[k].tint).multiplyScalar(0.7 + glow * 1.9)
    })
  })
  return (
    <group>
      <mesh geometry={own.skins} material={own.skin} raycast={ignore} />
      <mesh geometry={own.lines} material={own.light} raycast={ignore} />
      <group ref={spin} position={[RING.x, RING.y, RING.z]}>
        <mesh geometry={own.spokes} material={own.wheel} raycast={ignore} renderOrder={2} />
      </group>
      <group ref={halos}>
        {HALOS.map((h, k) => (
          <mesh key={k} geometry={own.halo} material={own.haloLight[k]} position={[h.x, h.y, h.z]} scale={h.size} raycast={ignore} />
        ))}
      </group>
    </group>
  )
}
