import { useMemo } from 'react'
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

const CODE: Record<WalkPath['kind'], number> = { stroll: 0, ring: 1, cross: 2, stand: 3 }

/** One low-detail person. `aPart` says what each corner belongs to: 1 clothes, 2 skin, 3 hair, 4 legs, 5 arms; then left or right. */
function makePerson() {
  const part = (g: THREE.BufferGeometry, id: number, side = 0) => {
    const p = painted(g, '#fff')
    const n = p.attributes.position.count
    const tag = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) tag.set([id, side], i * 2)
    p.deleteAttribute('color')
    p.setAttribute('aPart', new THREE.BufferAttribute(tag, 2))
    return p
  }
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
    if (aPart.x > 3.5) {
      bool arm = aPart.x > 4.5;
      float angle = sin(phase) * aPart.y * (arm ? -0.45 : 0.5) * pWalking;
      // Someone standing about holds a phone up now and then.
      if (arm && aMove.x > 2.5 && aPart.y > 0.0 && aLook.w > 0.6) angle = -1.5;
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

/** People out and about: strolling, gathering, and crossing when the lights allow. All moved by the graphics card, in one draw call. */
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

    const person = makePerson()
    const geometry = new THREE.InstancedBufferGeometry()
    for (const [name, a] of Object.entries(person.attributes)) geometry.setAttribute(name, a)
    const add = (name: string, data: Float32Array, size: number) => geometry.setAttribute(name, new THREE.InstancedBufferAttribute(data, size))
    add('aPath', path, 4)
    add('aMove', move, 4)
    add('aLook', look, 4)
    ;['aCloth', 'aSkin', 'aHair', 'aLegs'].forEach((name, c) => add(name, paint[c], 3))
    geometry.instanceCount = n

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
          vPaint = aPart.x < 1.5 || aPart.x > 4.5 ? aCloth : aPart.x < 2.5 ? aSkin : aPart.x < 3.5 ? aHair : aLegs;
          // Hands are bare.
          if (aPart.x > 4.5 && position.y < 0.95) vPaint = aSkin;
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
    return { geometry, material, depth, uniforms }
  }, [count])
  useDisposeOnUnmount({ a: own.geometry, b: own.material, c: own.depth })

  useFrame(({ clock, camera }) => {
    own.uniforms.uTime.value = clock.elapsedTime
    own.uniforms.uVisitor.value.set(camera.position.x, camera.position.z, camera.position.y < 6 ? 1 : 0)
  })

  return <mesh geometry={own.geometry} material={own.material} customDepthMaterial={own.depth} castShadow frustumCulled={false} raycast={() => undefined} />
}
