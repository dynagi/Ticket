import { useMemo } from 'react'
import * as THREE from 'three'
import { BUILDINGS } from '../../city/buildings'
import { SKY_LANES } from '../../city/future'
import { dayLive } from '../../store/useDayNight'
import { useFrame } from '../cityFrame'
import { block, join, painted } from '../paint'
import { seededRandom, useDisposeOnUnmount } from '../utils'

const HULL = ['#eef3f8', '#dfe6ee', '#2a303b', '#c4ccd8', '#f0b03c', '#b8324a', '#2b62b8', '#1d9485', '#7a5bd6']

/** Sleek flying car, nose towards +z. `aGlow` marks the parts that shine, `aPanel` the ones in the owner's colour. */
function makeCraft() {
  const pod = (r: number, w: number, h: number, long: number, color: string) => painted(new THREE.SphereGeometry(r, 16, 10).scale(w, h, long), color)
  const panels = join([
    pod(1, 1.05, 0.46, 2.5, '#fff'),
    block([2.9, 0.1, 0.9], [0, -0.05, -0.9], '#fff'),
    ...[1, -1].map((s) => painted(new THREE.BoxGeometry(0.07, 0.62, 0.8).rotateX(-0.35).translate(s * 0.72, 0.42, -1.95), '#fff')),
  ])
  const dark = join([
    pod(0.82, 0.92, 0.62, 1.5, '#121c2a').translate(0, 0.26, 0.1),
    ...[1, -1].flatMap((s) => [
      painted(new THREE.CylinderGeometry(0.52, 0.42, 0.26, 14).translate(s * 1.45, -0.06, -0.9), '#2a303b'),
      painted(new THREE.CylinderGeometry(0.4, 0.34, 0.2, 14).translate(s * 1.05, -0.12, 1.25), '#2a303b'),
    ]),
  ])
  const lights = join([
    block([1.15, 0.07, 0.1], [0, 0.04, 2.3], '#f4fbff'),
    block([1.3, 0.08, 0.1], [0, 0.1, -2.35], '#ff2b3a'),
    block([0.5, 0.05, 2.6], [0, -0.45, 0], '#35e8d6'),
    ...[1, -1].flatMap((s) => [
      painted(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 14).translate(s * 1.45, -0.21, -0.9), '#48d8ff'),
      painted(new THREE.CylinderGeometry(0.31, 0.31, 0.05, 14).translate(s * 1.05, -0.24, 1.25), '#48d8ff'),
    ]),
  ])
  const sizes = [panels, dark, lights].map((g) => g.attributes.position.count)
  const whole = sizes[0] + sizes[1] + sizes[2]
  const glow = new Float32Array(whole).fill(1, sizes[0] + sizes[1])
  const panel = new Float32Array(whole).fill(1, 0, sizes[0])
  const body = join([panels, dark, lights])
  body.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1))
  body.setAttribute('aPanel', new THREE.BufferAttribute(panel, 1))
  return body
}

const FLIGHT = /* glsl */ `
  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute vec4 aTrip;   // seconds end to end, place along it, seed, 1 if it only goes up and down
  uniform float uTime;
  vec3 fAt;
  float fYaw;
  float fSize;
  void fly() {
    float u = fract(uTime / aTrip.x + aTrip.y);
    if (aTrip.w > 0.5) {
      // Stands on its pad, then lifts off; later comes down again.
      float up = smoothstep(0.42, 0.62, u) * (1.0 - smoothstep(0.8, 0.97, u));
      fAt = aFrom + vec3(0.0, up * up * 46.0 + 0.75, 0.0);
      fYaw = aTrip.z * 6.28 + up * 2.4;
      fSize = 1.0 - smoothstep(0.8, 0.98, up);
    } else {
      fAt = mix(aFrom, aTo, u) + vec3(0.0, sin(uTime * 0.9 + aTrip.z * 40.0) * 0.5 + (aTrip.z - 0.5) * 3.0, 0.0);
      vec2 d = aTo.xz - aFrom.xz;
      fYaw = atan(d.x, d.y);
      // Grown and shrunk far out in the haze, so nobody sees them appear.
      fSize = smoothstep(0.0, 0.05, u) * smoothstep(1.0, 0.95, u);
    }
    fSize *= 1.25;
  }
  vec3 heading(vec3 v) { float c = cos(fYaw); float s = sin(fYaw); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }`

/** A streak of light from z0 to z1: two crossed strips, so it shows from every side. */
function streak(z0: number, z1: number, w: number, color: string) {
  return [0, Math.PI / 2].map((turn) => {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5).scale(w, 1, z1 - z0).rotateZ(turn).translate(0, 0.06, z0).toNonIndexed()
    // 1 next to the car, 0 at the far end.
    const p = g.attributes.position
    const fade = new Float32Array(p.count * 2)
    for (let i = 0; i < p.count; i++) fade.set([g.attributes.uv.getX(i), z0 < 0 ? (p.getZ(i) - z0) / (z1 - z0) : 1 - (p.getZ(i) - z0) / (z1 - z0)], i * 2)
    const out = painted(g, color)
    out.setAttribute('aFade', new THREE.BufferAttribute(fade, 2))
    return out
  })
}

/** Flying cars in lanes over every street, and air taxis calling at the rooftop pads. Moved entirely by the graphics card, in two draws. */
export default function SkyTraffic({ count }: { count: number }) {
  const own = useMemo(() => {
    const rand = seededRandom(2099)
    const total = SKY_LANES.reduce((s, l) => s + l.weight, 0)
    const from: number[] = []
    const to: number[] = []
    const trip: number[] = []
    const tint: number[] = []
    const color = new THREE.Color()
    const add = (a: number[], b: number[], t: number[]) => {
      from.push(...a)
      to.push(...b)
      trip.push(...t)
      color.set(HULL[Math.floor(rand() * HULL.length)]).toArray(tint, tint.length)
    }
    for (const l of SKY_LANES) {
      const n = Math.max(1, Math.round((count * l.weight) / total))
      const time = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1], l.b[2] - l.a[2]) / l.speed
      // Everyone in a lane keeps the same speed, so nobody catches anybody up.
      for (let k = 0; k < n; k++) add(l.a, l.b, [time, (k + 0.2 + rand() * 0.6) / n, rand(), 0])
    }
    for (const b of BUILDINGS.filter((o) => !o.far && o.roof === 'helipad').slice(0, 14)) {
      const at = [b.x, b.h + 0.7, b.z]
      add(at, at, [46 + rand() * 30, rand(), rand(), 1])
    }
    const instanced = (shape: THREE.BufferGeometry) => {
      const g = new THREE.InstancedBufferGeometry()
      for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a)
      for (const [name, list, width] of [['aFrom', from, 3], ['aTo', to, 3], ['aTrip', trip, 4], ['aTint', tint, 3]] as const) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list), width))
      g.instanceCount = from.length / 3
      return g
    }
    const uniforms = { uTime: { value: 0 }, uGlow: { value: 0 } }
    const craft = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.45 })
    craft.customProgramCacheKey = () => 'craft'
    craft.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${FLIGHT}\nattribute float aGlow;\nattribute float aPanel;\nattribute vec3 aTint;\nvarying float vGlowing;\nvarying vec3 vTint;`)
        .replace('#include <beginnormal_vertex>', 'fly();\nvGlowing = aGlow;\nvTint = mix(vec3(1.0), aTint, aPanel);\nvec3 objectNormal = heading(normal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = heading(position * fSize) + fAt;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGlowing;\nvarying vec3 vTint;\nuniform float uGlow;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTint;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vGlowing * (0.5 + uGlow * 3.6);')
    }
    const trail = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `${FLIGHT}
        attribute vec3 color;
        attribute vec2 aFade;
        varying vec3 vC;
        varying vec2 vFade;
        void main() {
          fly();
          vFade = aFade;
          vC = color * (1.0 - aTrip.w) * fSize;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(heading(position * fSize) + fAt, 1.0);
        }`,
      fragmentShader: `
        uniform float uGlow;
        varying vec3 vC;
        varying vec2 vFade;
        void main() {
          float side = 1.0 - abs(vFade.x - 0.5) * 2.0;
          gl_FragColor = vec4(vC * vFade.y * vFade.y * side * (0.05 + uGlow * 1.1), 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
    return {
      body: instanced(makeCraft()),
      light: instanced(join([...streak(-13, -2.3, 0.9, '#ff2538'), ...streak(2.3, 6.5, 0.55, '#4f7890')])),
      craft,
      trail,
      uniforms,
    }
  }, [count])
  useDisposeOnUnmount({ a: own.body, b: own.light, c: own.craft, d: own.trail })
  useFrame(({ clock }) => {
    own.uniforms.uTime.value = clock.elapsedTime
    own.uniforms.uGlow.value = dayLive.glow
  })
  return (
    <>
      <mesh geometry={own.body} material={own.craft} frustumCulled={false} raycast={() => undefined} />
      <mesh geometry={own.light} material={own.trail} frustumCulled={false} raycast={() => undefined} renderOrder={3} />
    </>
  )
}
