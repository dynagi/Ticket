import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { WALKS, type WalkPath } from '../../city/buildings'
import { SIGNAL } from '../../city/plan'
import { useFrame } from '../cityFrame'
import { join, painted } from '../paint'
import { seededRandom, useDisposeOnUnmount } from '../utils'

const CLOTH = ['#c0392b', '#e67e22', '#d9a21b', '#16a085', '#2c3e50', '#7d3c98', '#f3e5cf', '#1f618d', '#c2185b', '#2e8b57', '#e8eaf0', '#34495e']
const SKIN = ['#8d5524', '#a0673a', '#c68642', '#7a4a2a', '#b87a4b']
const HAIR = ['#17120f', '#221712', '#2d1d15', '#17120f', '#f2a922', '#c0262d', '#1f7a7a']
const LEGS = ['#f3e5cf', '#26303f', '#3b4a63', '#5a4636', '#1d1f26']

/** Detailed figures: how near in metres, and how many at most. */
const NEAR = 34
const NEAR_MOST = 90

const CODE: Record<WalkPath['kind'], number> = { stroll: 0, ring: 1, cross: 2, stand: 3 }

const part = (g: THREE.BufferGeometry, id: number, side = 0) => {
  const p = painted(g, '#fff')
  const n = p.attributes.position.count
  const tag = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) tag.set([id, side], i * 2)
  p.deleteAttribute('color')
  p.setAttribute('aPart', new THREE.BufferAttribute(tag, 2))
  return p
}

/**
 * One person. `aPart` says what each corner belongs to: 1 clothes, 2 skin, 3 hair, 4 legs, 5 arms,
 * 6 shoes, 7 features, 8 shoulder bag, 9 long hair; then left or right. Not everyone has the last two.
 */
function makePerson() {
  const turned = (points: [number, number][], sides: number) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), sides)
  return join([
    // Hips, waist, chest, shoulders.
    part(turned([[0.172, 0.84], [0.175, 0.94], [0.15, 1.08], [0.172, 1.27], [0.186, 1.38], [0.15, 1.46], [0.062, 1.505]], 10).scale(1.16, 1, 0.72), 1),
    part(new THREE.CylinderGeometry(0.052, 0.062, 0.13, 7).translate(0, 1.54, 0), 2),
    part(turned([[0, 1.585], [0.062, 1.6], [0.1, 1.66], [0.117, 1.74], [0.106, 1.82], [0.06, 1.872], [0, 1.885]], 10).scale(0.94, 1, 1.06), 2),
    // Hair sits back from the face.
    part(new THREE.SphereGeometry(0.13, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56).rotateX(-0.42).scale(0.98, 1.08, 1.04).translate(0, 1.765, -0.012), 3),
    part(new THREE.ConeGeometry(0.018, 0.045, 4).rotateX(0.35).translate(0, 1.715, 0.128), 2),
    ...[1, -1].flatMap((s) => [
      part(new THREE.BoxGeometry(0.024, 0.016, 0.01).translate(s * 0.042, 1.752, 0.112), 7),
      part(turned([[0.048, 0.07], [0.056, 0.3], [0.062, 0.46], [0.084, 0.72], [0.09, 0.9]], 7).translate(s * 0.092, 0, 0), 4, s),
      part(new THREE.SphereGeometry(0.06, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.85, 1.15, 2.05).translate(s * 0.092, 0.005, 0.045), 6, s),
      part(turned([[0.03, 0.9], [0.036, 0.96], [0.043, 1.14], [0.05, 1.3], [0.054, 1.39], [0.03, 1.44], [0, 1.45]], 7).translate(s * 0.235, 0, 0), 5, s),
      part(new THREE.SphereGeometry(0.044, 6, 5).scale(0.65, 1.35, 1).translate(s * 0.235, 0.86, 0.005), 5, s),
    ]),
    part(new THREE.BoxGeometry(0.1, 0.24, 0.28).translate(0.27, 0.98, -0.02), 8),
    part(new THREE.BoxGeometry(0.43, 0.022, 0.03).rotateZ(-0.98).translate(0.05, 1.28, 0.136), 8),
    part(new THREE.CapsuleGeometry(0.085, 0.26, 2, 7).scale(1.15, 1, 0.5).translate(0, 1.5, -0.12), 9),
  ])
}

/** Someone too far off for a face. */
function makeFarPerson() {
  return join([
    part(new THREE.CylinderGeometry(0.17, 0.2, 0.62, 8).scale(1.15, 1, 0.72).translate(0, 1.16, 0), 1),
    part(new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.1, 0.45, 0.72).translate(0, 1.47, 0), 1),
    part(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 6).translate(0, 1.56, 0), 2),
    part(new THREE.SphereGeometry(0.125, 9, 7).scale(0.92, 1.15, 1).translate(0, 1.72, 0), 2),
    part(new THREE.SphereGeometry(0.138, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(0, 1.75, -0.018), 3),
    ...[1, -1].flatMap((s) => [
      part(new THREE.CylinderGeometry(0.075, 0.06, 0.88, 6).translate(s * 0.095, 0.44, 0), 4, s),
      part(new THREE.CylinderGeometry(0.05, 0.042, 0.6, 5).translate(s * 0.26, 1.16, 0), 5, s),
    ]),
  ])
}

const COMMON = /* glsl */ `
  attribute vec2 aPart;
  attribute vec4 aPath;
  attribute vec4 aMove;   // kind, speed, place along the path, sideways offset
  attribute vec4 aLook;   // size, skirt, when a crossing starts, seed
  uniform float uTime;
  uniform vec3 uVisitor;
  float pHeading;
  float pStep;
  float pWalking;
  vec2 pAt;
  void person() {
    float seed = aLook.w;
    pStep = 0.0;
    pWalking = 1.0;
    if (aMove.x < 0.5) {
      vec2 d = aPath.zw - aPath.xy;
      float len = max(length(d), 0.01);
      vec2 dir = d / len;
      float u = mod(uTime * aMove.y / len + aMove.z * 2.0, 2.0);
      float back = step(1.0, u);
      // Keep left of whoever is coming the other way.
      pAt = aPath.xy + d * mix(u, 2.0 - u, back) + vec2(-dir.y, dir.x) * (aMove.w + mix(-0.35, 0.35, back));
      pHeading = atan(dir.x, dir.y) + back * 3.14159;
      pStep = uTime * aMove.y;
    } else if (aMove.x < 1.5) {
      float way = aMove.w < 0.0 ? -1.0 : 1.0;
      vec2 r = aPath.xy + aMove.w * 0.6;
      float a = aMove.z * 6.28318 + way * uTime * aMove.y / r.x;
      pAt = vec2(sin(a), cos(a)) * r;
      vec2 t = vec2(cos(a) * r.x, -sin(a) * r.y) * way;
      pHeading = atan(t.x, t.y);
      pStep = uTime * aMove.y;
    } else if (aMove.x < 2.5) {
      // Wait for the light, then cross while the traffic stands still.
      vec2 d = aPath.zw - aPath.xy;
      float len = length(d);
      vec2 dir = d / len;
      float turn = uTime - aLook.z - aMove.z * 1.6 - 0.4;
      float n = floor(turn / ${SIGNAL.cycle.toFixed(1)});
      float t = turn - n * ${SIGNAL.cycle.toFixed(1)};
      float pace = max(aMove.y, len / 8.4);
      float f = clamp(t * pace / len, 0.0, 1.0);
      float back = mod(n + floor(seed * 2.0), 2.0);
      pAt = aPath.xy + d * mix(f, 1.0 - f, back) + vec2(-dir.y, dir.x) * aMove.w;
      // Having crossed, turn round ready for next time.
      float turned = smoothstep(0.0, 1.5, t - len / pace - 1.0);
      pHeading = atan(dir.x, dir.y) + (back + turned) * 3.14159;
      pWalking = f < 1.0 ? 1.0 : 0.0;
      pStep = min(t, len / pace) * pace;
    } else {
      pAt = aPath.xy;
      pHeading = aPath.z + sin(uTime * 0.4 + seed * 40.0) * 0.3;
      pWalking = 0.0;
    }
    // Step round the visitor.
    vec2 away = pAt - uVisitor.xy;
    float gap = length(away);
    if (uVisitor.z > 0.5 && gap < 1.9 && gap > 0.001) pAt += away / gap * (1.9 - gap);
  }
  vec3 turnY(vec3 v, float a) { float c = cos(a); float s = sin(a); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
  vec3 posed(vec3 p) {
    float phase = pStep * 3.6 + aLook.w * 6.28;
    // Only some carry a bag or wear their hair long.
    if (aPart.x > 8.5) { if (aLook.y < 0.5) p = vec3(0.0, 1.5, 0.0); }
    else if (aPart.x > 7.5) { if (fract(aLook.w * 7.0) < 0.6) p = vec3(0.0, 1.2, 0.0); }
    else if (aPart.x > 6.5) {}
    else if (aPart.x > 3.5) {
      bool arm = aPart.x > 4.5 && aPart.x < 5.5;
      // Knees fold as the leg swings through; elbows stay a little bent.
      float joint = arm ? 1.15 : 0.47;
      if (p.y < joint) {
        float bendBy = arm ? -0.3 - 0.25 * pWalking : 0.9 * max(0.0, -aPart.y * cos(phase)) * pWalking;
        if (arm && aMove.x > 2.5 && aPart.y > 0.0 && aLook.w > 0.6) bendBy = -1.0;
        float d = p.y - joint;
        p.yz = vec2(joint + d * cos(bendBy) - p.z * sin(bendBy), d * sin(bendBy) + p.z * cos(bendBy));
      }
      float angle = sin(phase) * aPart.y * (arm ? -0.45 : 0.5) * pWalking;
      // Someone standing about holds a phone up now and then.
      if (arm && aMove.x > 2.5 && aPart.y > 0.0 && aLook.w > 0.6) angle = -0.7;
      float hip = arm ? 1.44 : 0.88;
      float y = p.y - hip;
      p = vec3(p.x, hip + y * cos(angle) - p.z * sin(angle), y * sin(angle) + p.z * cos(angle));
    } else if (aPart.x < 1.5) {
      // Long kurtas and saris reach down over the legs.
      float low = 1.0 - smoothstep(0.86, 1.0, p.y);
      p.y -= low * aLook.y * 0.62;
      p.xz *= 1.0 + low * aLook.y * 0.35;
    }
    p.y += abs(cos(phase)) * 0.035 * pWalking;
    return p * aLook.x;
  }`
const BEGIN = 'vec3 transformed = turnY(posed(position), pHeading) + vec3(pAt.x, 0.0, pAt.y);'

/** People out and about: strolling, gathering, and crossing when the lights allow. All moved by the graphics card, in two draw calls. */
export default function Crowd({ count }: { count: number }) {
  const own = useMemo(() => {
    const rand = seededRandom(42)
    const total = WALKS.reduce((s, w) => s + w.weight, 0)
    // Everyone gets a path in proportion to how busy it is.
    const chosen: WalkPath[] = []
    let carry = 0
    for (const w of WALKS) {
      carry += (w.weight / total) * count
      while (chosen.length < Math.round(carry)) chosen.push(w)
    }
    const n = chosen.length
    const path = new Float32Array(n * 4)
    const move = new Float32Array(n * 4)
    const look = new Float32Array(n * 4)
    const paint = [0, 1, 2, 3].map(() => new Float32Array(n * 3))
    const color = new THREE.Color()
    chosen.forEach((w, k) => {
      const spread = 'spread' in w ? (rand() - 0.5) * 2 * w.spread : 0
      if (w.kind === 'ring') path.set([w.rx, w.rz, 0, 0], k * 4)
      else if (w.kind === 'stand') path.set([w.at[0] + (rand() - 0.5) * 1.1, w.at[1] + (rand() - 0.5) * 1.1, w.heading, 0], k * 4)
      else path.set([...w.a, ...w.b], k * 4)
      move.set([CODE[w.kind], 0.95 + rand() * 0.55, rand(), w.kind === 'ring' ? (rand() - 0.5) * 2 || 0.2 : spread], k * 4)
      const skirt = rand() < 0.38 ? 0.55 + rand() * 0.45 : rand() * 0.22
      look.set([0.88 + rand() * 0.16, skirt, w.kind === 'cross' ? w.start : 0, rand()], k * 4)
      ;[CLOTH, SKIN, HAIR, LEGS].forEach((list, c) => color.set(list[Math.floor(rand() * list.length)]).toArray(paint[c], k * 3))
    })

    const data: [string, Float32Array, number][] = [['aPath', path, 4], ['aMove', move, 4], ['aLook', look, 4], ...['aCloth', 'aSkin', 'aHair', 'aLegs'].map((name, c): [string, Float32Array, number] => [name, paint[c], 3])]
    const build = (person: THREE.BufferGeometry, size: number) => {
      const g = new THREE.InstancedBufferGeometry()
      for (const [name, a] of Object.entries(person.attributes)) g.setAttribute(name, a)
      for (const [name, , width] of data) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(size * width), width).setUsage(THREE.DynamicDrawUsage))
      g.instanceCount = 0
      return g
    }
    const geometry = build(makePerson(), Math.min(n, NEAR_MOST))
    const farGeometry = build(makeFarPerson(), n)

    /** Roughly where someone is, worked out the same way as in the shader. */
    const where = (k: number, time: number): [number, number] => {
      const [a, b, c, d] = path.subarray(k * 4, k * 4 + 4)
      const [kind, speed, place, off] = move.subarray(k * 4, k * 4 + 4)
      if (kind === 0) {
        const len = Math.max(Math.hypot(c - a, d - b), 0.01)
        const u = (((time * speed) / len + place * 2) % 2 + 2) % 2
        const f = u < 1 ? u : 2 - u
        return [a + (c - a) * f, b + (d - b) * f]
      }
      if (kind === 1) {
        const angle = place * 6.28318 + ((off < 0 ? -1 : 1) * time * speed) / (a + off * 0.6)
        return [Math.sin(angle) * a, Math.cos(angle) * b]
      }
      return kind === 2 ? [(a + c) / 2, (b + d) / 2] : [a, b]
    }
    const away = new Float32Array(n)
    const order = Array.from({ length: n }, (_, k) => k)
    /** The nearest few get the detailed figure, and everyone else the plain one. */
    const sort = (time: number, x: number, y: number, z: number) => {
      for (let k = 0; k < n; k++) {
        const [px, pz] = where(k, time)
        away[k] = Math.hypot(px - x, y, pz - z)
      }
      order.sort((p, q) => away[p] - away[q])
      let near = 0
      while (near < Math.min(n, NEAR_MOST) && away[order[near]] < NEAR) near++
      for (const [g, from, to] of [[geometry, 0, near], [farGeometry, near, n]] as const) {
        for (const [name, all, width] of data) {
          const a = g.getAttribute(name) as THREE.InstancedBufferAttribute
          for (let i = from; i < to; i++) for (let j = 0; j < width; j++) a.array[(i - from) * width + j] = all[order[i] * width + j]
          a.needsUpdate = true
        }
        g.instanceCount = to - from
      }
    }

    const uniforms = { uTime: { value: 0 }, uVisitor: { value: new THREE.Vector3() } }
    const material = new THREE.MeshStandardMaterial({ roughness: 0.85 })
    material.customProgramCacheKey = () => 'crowd'
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${COMMON}\nattribute vec3 aCloth;\nattribute vec3 aSkin;\nattribute vec3 aHair;\nattribute vec3 aLegs;\nvarying vec3 vPaint;`)
        .replace(
          '#include <beginnormal_vertex>',
          `person();
          vPaint = aPart.x < 1.5 ? aCloth : aPart.x < 2.5 ? aSkin : aPart.x < 3.5 ? aHair : aPart.x < 4.5 ? aLegs : aPart.x < 5.5 ? aCloth : aPart.x < 6.5 ? vec3(0.035, 0.028, 0.03) : aPart.x < 7.5 ? vec3(0.012) : aPart.x < 8.5 ? aHair.grb * 2.0 + 0.06 : vec3(0.012, 0.008, 0.007);
          // Hands are bare, and so are some forearms.
          if (aPart.x > 4.5 && aPart.x < 5.5 && position.y < (aLook.w > 0.45 ? 1.2 : 0.91)) vPaint = aSkin;
          // A lighter hem and neckline.
          if (aPart.x < 1.5 && (position.y < 0.86 || position.y > 1.48)) vPaint = mix(vPaint, vec3(0.9, 0.75, 0.45), 0.45);
          vec3 objectNormal = turnY(normal, pHeading);`,
        )
        .replace('#include <begin_vertex>', BEGIN)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPaint;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vPaint;')
    }
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
    depth.customProgramCacheKey = () => 'crowd-depth'
    depth.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${COMMON}`).replace('#include <begin_vertex>', `person();\n${BEGIN}`)
    }
    return { geometry, farGeometry, material, depth, uniforms, sort }
  }, [count])
  useDisposeOnUnmount({ a: own.geometry, d: own.farGeometry, b: own.material, c: own.depth })

  const next = useRef(0)
  const last = useRef([Infinity, 0])
  useFrame(({ clock, camera }) => {
    const { x, y, z } = camera.position
    if (clock.elapsedTime > next.current || Math.hypot(x - last.current[0], z - last.current[1]) > 6) {
      next.current = clock.elapsedTime + 0.5
      last.current = [x, z]
      own.sort(clock.elapsedTime, x, y, z)
    }
    own.uniforms.uTime.value = clock.elapsedTime
    own.uniforms.uVisitor.value.set(camera.position.x, camera.position.z, camera.position.y < 6 ? 1 : 0)
  })

  // A new crowd starts empty until it is first sorted.
  useEffect(() => {
    next.current = 0
  }, [own])

  return (
    <>
      <mesh geometry={own.farGeometry} material={own.material} frustumCulled={false} raycast={() => undefined} />
      <mesh geometry={own.geometry} material={own.material} customDepthMaterial={own.depth} castShadow frustumCulled={false} raycast={() => undefined} />
    </>
  )
}
