import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { cinemaApi } from '../../../data/cinema/cinemaApi'
import type { Movie } from '../../../data/cinema/types'
import { tone, useOwn } from '../parts'
import { series } from './kit'
import { filmsFor, posterTexture, thing } from './riders'
import { EDGE, FAR_AT, FAR_SCALE, farLandmark, type Look, LOOKS, PLAIN_LOOK, RIVER, ribbon, riverPoint, skyline } from './skyline'

// Everything behind the city's island, out to the horizon: the rest of the city with its lights on,
// two more of its landmarks, the sea, river or land it stands on, and the sky above it with clouds,
// birds and kites, film strips curling round, and posters of what is showing there.

const LIT = '#ffd98a'
const TAU = Math.PI * 2
const OUT = /* glsl */ `#include <colorspace_fragment>`
const HASH = /* glsl */ `float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }`

/** Paint for the skyline's boxes: lower floors melting into the haze, windows lit at random, crowns on the towers. */
function makeSkyline(haze: string, share: number, mirror: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: { uHaze: { value: tone(haze) }, uLit: { value: tone(LIT) }, uWin: { value: share }, uTime: { value: 0 }, uMirror: { value: mirror ? 1 : 0 } },
    vertexShader: /* glsl */ `
      uniform float uTime, uMirror;
      varying vec3 vN, vL, vC; varying float vSeed, vH;
      void main() {
        mat4 m = modelMatrix * instanceMatrix;
        vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9, 78.2))) * 43758.5);
        vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vL = position * s;
        vH = s.y;
        vC = vec3(0.7, 0.65, 0.9);
        #ifdef USE_INSTANCING_COLOR
          vC = instanceColor;
        #endif
        vN = normalize(mat3(m) * (normal / (s * s)));
        vec4 w = m * vec4(position, 1.0);
        // In the water the reflection wavers from side to side.
        if (uMirror > 0.5) w.xz += vec2(w.z, -w.x) / max(1.0, length(w.xz)) * sin(w.y * 1.7 + uTime * 2.2) * 0.35;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uHaze, uLit; uniform float uWin, uTime, uMirror;
      varying vec3 vN, vL, vC; varying float vSeed, vH;
      ${HASH}
      void main() {
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 c = vC * (0.8 + 0.28 * (0.5 + 0.5 * dot(n, normalize(vec3(-0.4, 0.5, 0.75)))));
        if (n.y > 0.5) c *= 0.9;
        c = mix(c, uHaze, 0.3 + 0.45 * (1.0 - smoothstep(0.0, 8.0, vL.y)));
        if (abs(n.y) < 0.5) {
          vec2 q = vec2(abs(n.x) > abs(n.z) ? vL.z : vL.x, vL.y) / vec2(1.4, 1.1);
          vec2 f = fract(q);
          vec2 w = fwidth(q);
          float pane = step(0.24, f.x) * step(f.x, 0.76) * step(0.28, f.y) * step(f.y, 0.78) * smoothstep(0.7, 0.3, max(w.x, w.y));
          vec2 cell = floor(q) + vSeed * 173.0;
          float r = hash(cell);
          // Now and then a light goes on or off.
          float r2 = hash(cell + floor(uTime * 0.05 + r * 9.0) * 3.1);
          float on = step(1.0 - uWin, mix(r, r2, 0.3)) * step(1.2, vL.y) * step(vL.y, vH - 0.6);
          c = mix(c, mix(c * 0.9, uLit * (0.85 + 0.25 * r), on), pane);
          c = mix(c, uLit, step(9.0, vH) * smoothstep(0.9, 0.2, vH - vL.y) * 0.6);
        }
        if (uMirror > 0.5) c *= 0.78;
        gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(2.2)), 1.0);
        ${OUT}
      }`,
  })
}

/** Paint for built things with colours of their own: the far landmarks, kites and boats. `fog` hazes them into the horizon. */
function makeHazed(haze: string, fog: number) {
  return new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms: { uHaze: { value: tone(haze) }, uFog: { value: fog } },
    vertexShader: /* glsl */ `
      attribute float aGlow;
      varying vec3 vC, vN; varying float vGlow, vY;
      void main() {
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
        #endif
        vC = color; vGlow = aGlow; vY = position.y;
        vN = normalize(mat3(m) * normal);
        gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uHaze; uniform float uFog;
      varying vec3 vC, vN; varying float vGlow, vY;
      void main() {
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        float sun = max(0.0, dot(n, normalize(vec3(-0.45, 0.7, 0.6))));
        vec3 c = vC * (0.58 + 0.42 * sun + 0.1 * (0.5 + 0.5 * n.y));
        c = mix(c, uHaze, uFog * (0.65 + 0.35 * (1.0 - smoothstep(0.0, 16.0, vY))));
        vec3 lin = pow(clamp(c, 0.0, 1.0), vec3(2.2)) + vec3(1.0, 0.78, 0.45) * vGlow * 0.85;
        gl_FragColor = vec4(lin, 1.0);
        ${OUT}
      }`,
  })
}

/** The rest of the city round the horizon, its reflection in the water, and red lights blinking on its towers. */
function Skyline({ city, look, haze, count, still }: { city: string; look: Look; haze: string; count: number; still: boolean }) {
  const wet = look.shore !== 'land'
  const own = useOwn(() => ({
    up: makeSkyline(haze, look.lit, false),
    down: makeSkyline(haze, look.lit, true),
    box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    lights: new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uScale: { value: 800 } },
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime, uScale; varying float vOn;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vOn = uTime <= 0.0 ? 1.0 : 0.2 + 0.8 * step(0.6, fract(uTime * 0.55 + aSeed));
          gl_PointSize = 1.3 * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vOn;
        void main() {
          float a = smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5));
          gl_FragColor = vec4(vec3(1.0, 0.22, 0.2) * a * vOn, 1.0);
        }`,
    }),
  }))
  const buildings = useMemo(() => skyline(city, look, count), [city, look, count])
  const beacons = useMemo(() => {
    const tall = buildings.filter((b) => b.height > 9)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(tall.flatMap((b) => b.top.toArray()), 3))
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(tall.map((_, i) => (i * 0.37) % 1), 1))
    return g
  }, [buildings])
  useEffect(() => () => beacons.dispose(), [beacons])
  const up = useRef<THREE.InstancedMesh>(null)
  const down = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    for (const m of [up.current, down.current]) {
      if (!m) continue
      buildings.forEach((b, i) => {
        m.setMatrixAt(i, b.matrix)
        m.setColorAt(i, b.colour)
      })
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }, [buildings])
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const gl = useThree((s) => s.gl)
  useFrame(({ clock }) => {
    const t = still ? 0 : clock.elapsedTime
    own.up.uniforms.uTime.value = t
    own.down.uniforms.uTime.value = t
    own.lights.uniforms.uTime.value = t
    own.lights.uniforms.uScale.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360))
  })
  return (
    <>
      <instancedMesh ref={up} args={[own.box, own.up, buildings.length]} frustumCulled={false} />
      {wet && (
        <group scale-y={-1}>
          <instancedMesh ref={down} args={[own.box, own.down, buildings.length]} frustumCulled={false} renderOrder={-12} />
        </group>
      )}
      <points geometry={beacons} material={own.lights} frustumCulled={false} />
    </>
  )
}

/** The ground out to the horizon: sea, a river running through, or land sprinkled with street lights. */
function Shore({ look, haze, still }: { look: Look; haze: string; still: boolean }) {
  const { mat } = useOwn(() => ({
    mat: new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uWater: { value: tone(look.water) },
        uGround: { value: tone(look.ground) },
        uHaze: { value: tone(haze) },
        uLit: { value: tone(LIT) },
        uTime: { value: 0 },
        uMode: { value: look.shore === 'sea' ? 1 : look.shore === 'river' ? 2 : 0 },
        uRiver: { value: new THREE.Vector2(RIVER.angle, RIVER.half) },
        uEdge: { value: EDGE },
      },
      vertexShader: 'varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vP;
        uniform vec3 uWater, uGround, uHaze, uLit; uniform float uTime, uMode, uEdge; uniform vec2 uRiver;
        ${HASH}
        void main() {
          vec2 p = vP.xz;
          float d = length(p);
          float c0 = cos(uRiver.x), s0 = sin(uRiver.x);
          float along = p.x * c0 + p.y * s0;
          float off = -p.x * s0 + p.y * c0 - sin(along * 0.035) * 7.0;
          // Sea up to the far shore where the city stands; or a river through it; or land all round.
          float wet = uMode > 1.5 ? 1.0 - smoothstep(uRiver.y - 0.8, uRiver.y + 0.8, abs(off))
                    : uMode > 0.5 ? 1.0 - smoothstep(78.0, 81.0, d) : 0.0;
          // Land, with street lights, thicker towards the city on the horizon.
          vec2 q = p / 1.7;
          float h = hash(floor(q));
          float dens = smoothstep(46.0, 90.0, d) * 0.2 + 0.03;
          float flick = uTime > 0.0 ? 0.8 + 0.2 * sin(uTime * 2.0 + h * 40.0) : 1.0;
          float lamp = step(1.0 - dens, h) * smoothstep(0.24, 0.05, length(fract(q) - 0.5)) * flick;
          vec3 land = mix(mix(uGround, uHaze, 0.25), uLit, lamp * 0.85);
          // Water, rippling, with glints of evening light.
          float wave = sin(p.x * 0.35 + uTime * 0.6) * sin(p.y * 0.3 - uTime * 0.5) + 0.5 * sin((p.x - p.y) * 0.9 + uTime * 1.2);
          vec3 water = mix(uWater * 0.86, mix(uWater, uHaze, 0.35), smoothstep(-1.0, 1.2, wave));
          water += vec3(1.0, 0.9, 0.7) * pow(max(0.0, wave - 0.9), 3.0) * 0.5;
          vec3 c = mix(land, water, wet);
          // A pale edge where the water meets the land.
          c = mix(c, vec3(0.96, 0.93, 0.9), wet * (1.0 - wet) * 2.0);
          // Water lets the city's reflection show through.
          float a = mix(1.0, 0.66, wet);
          c = mix(c, uHaze, smoothstep(uEdge * 0.55, uEdge * 0.95, d) * 0.85);
          a *= smoothstep(38.0, 50.0, d) * (1.0 - smoothstep(uEdge * 0.92, uEdge, d));
          gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(2.2)), a);
          ${OUT}
        }`,
    }),
  }))
  useFrame(({ clock }) => void (mat.uniforms.uTime.value = still ? 0 : clock.elapsedTime))
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={-0.01} material={mat} renderOrder={-9}>
      <circleGeometry args={[EDGE, 96]} />
    </mesh>
  )
}

/** Two more of the city's landmarks, standing out against the sky. */
function FarLandmarks({ look, haze }: { look: Look; haze: string }) {
  const { mat } = useOwn(() => ({ mat: makeHazed(haze, 0.32) }))
  return (
    <>
      {look.far.map((f) => {
        const at = f.at ?? FAR_AT
        return <mesh key={f.kind} geometry={farLandmark(f.kind)} material={mat} position={[Math.sin(f.angle) * at, 0, Math.cos(f.angle) * at]} rotation-y={f.angle + Math.PI} scale={FAR_SCALE} />
      })}
    </>
  )
}

/** Soft clouds, drifting slowly round. */
function Clouds({ count, glow, still }: { count: number; glow: string; still: boolean }) {
  const own = useOwn(() => ({
    plane: new THREE.PlaneGeometry(1, 1),
    mat: new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uGlow: { value: tone(glow) } },
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying float vSeed;
        void main() {
          vUv = uv;
          vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vSeed = fract(c.x * 0.137 + c.z * 0.071);
          vec2 s = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
          // Always face the camera.
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          gl_Position = projectionMatrix * viewMatrix * vec4(c + right * position.x * s.x + up * position.y * s.y, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying float vSeed; uniform vec3 uGlow;
        void main() {
          vec2 p = vUv - 0.5;
          float b = 0.0;
          for (int i = 0; i < 5; i++) {
            float k = float(i);
            vec2 o = vec2((k - 2.0) * 0.15, sin(k * 1.7 + vSeed * 6.3) * 0.07 - 0.04);
            float r = 0.13 + 0.07 * fract(sin(k * 3.1 + vSeed * 9.0) * 43758.5);
            b = max(b, smoothstep(r, r * 0.3, length(p - o)));
          }
          vec3 c = mix(uGlow, vec3(1.0), 0.45 + p.y * 1.5);
          gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(2.2)), b * 0.55);
          ${OUT}
        }`,
    }),
  }))
  const mesh = useRef<THREE.InstancedMesh>(null)
  const group = useRef<THREE.Group>(null)
  useLayoutEffect(() => {
    const m = mesh.current
    if (!m) return
    const r = series(41)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + r() * 0.5
      const d = 62 + r() * 36
      const w = 22 + r() * 18
      m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * d, 24 + r() * 16, Math.cos(a) * d), new THREE.Quaternion(), new THREE.Vector3(w, w * 0.38, 1)))
    }
    m.instanceMatrix.needsUpdate = true
  }, [count])
  useFrame((_, dt) => {
    if (!still && group.current) group.current.rotation.y += dt * 0.006
  })
  return (
    <group ref={group}>
      <instancedMesh ref={mesh} args={[own.plane, own.mat, count]} frustumCulled={false} renderOrder={-15} />
    </group>
  )
}

/** Two flocks of birds wheeling round the city, wings beating. */
function Birds({ count, still }: { count: number; still: boolean }) {
  const own = useOwn(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.25, 0, 0, -0.2, -1, 0, -0.1, 0, 0, -0.2, 0, 0, 0.25, 1, 0, -0.1], 3))
    g.computeVertexNormals()
    return {
      g,
      mat: new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 } },
        vertexShader: /* glsl */ `
          uniform float uTime;
          void main() {
            vec3 p = position;
            p.y += abs(p.x) * sin(uTime * 9.0 + float(gl_InstanceID) * 1.9) * 0.55;
            gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: `void main() {
  gl_FragColor = vec4(pow(vec3(0.29, 0.23, 0.47), vec3(2.2)), 1.0);
  ${OUT}
}`,
      }),
    }
  })
  const mesh = useRef<THREE.InstancedMesh>(null)
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(0.75, 0.75, 0.75), up: new THREE.Vector3(0, 1, 0) }), [])
  useFrame(({ clock }) => {
    const m = mesh.current
    if (!m) return
    const t = still ? 0 : clock.elapsedTime
    own.mat.uniforms.uTime.value = t
    for (let i = 0; i < count; i++) {
      const flock = i % 2
      const k = Math.floor(i / 2)
      const dir = flock ? -1 : 1
      const a = (flock ? 3 : 0) + dir * t * 0.09 - dir * k * 0.045
      const r = 31 + (k % 3) * 1.6 + flock * 6
      tmp.p.set(Math.sin(a) * r, 17 + flock * 3 + Math.sin(k * 2.3 + t * 0.6) * 0.8, Math.cos(a) * r)
      tmp.q.setFromAxisAngle(tmp.up, a + (dir > 0 ? Math.PI / 2 : -Math.PI / 2) + Math.PI)
      m.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s))
    }
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[own.g, own.mat, count]} frustumCulled={false} />
}

/** Kites over the rooftops, tugging on their strings. */
function Kites({ count, haze, still }: { count: number; haze: string; still: boolean }) {
  const { mat } = useOwn(() => ({ mat: makeHazed(haze, 0.08) }))
  const mesh = useRef<THREE.InstancedMesh>(null)
  const kites = useMemo(() => {
    const r = series(77)
    return Array.from({ length: count }, (_, i) => ({ a: (i / count) * TAU + r() * 0.4, d: 30 + r() * 14, y: 3.4 + r() * 3, p: r() * TAU }))
  }, [count])
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), e: new THREE.Euler(), q: new THREE.Quaternion(), s: new THREE.Vector3(1.7, 1.7, 1.7) }), [])
  useFrame(({ clock }) => {
    const m = mesh.current
    if (!m) return
    const t = still ? 0 : clock.elapsedTime
    kites.forEach((k, i) => {
      const a = k.a + Math.sin(t * 0.13 + k.p) * 0.05
      tmp.p.set(Math.sin(a) * k.d, k.y + Math.sin(t * 0.8 + k.p) * 0.7, Math.cos(a) * k.d)
      tmp.q.setFromEuler(tmp.e.set(Math.sin(t * 0.9 + k.p) * 0.12, a + Math.PI, Math.sin(t * 1.3 + k.p) * 0.3, 'YXZ'))
      m.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s))
    })
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[thing('kite'), mat, count]} frustumCulled={false} />
}

/** Boats making their way along the river or across the bay. */
function Boats({ count, look, haze, still }: { count: number; look: Look; haze: string; still: boolean }) {
  const { mat } = useOwn(() => ({ mat: makeHazed(haze, 0.15) }))
  const mesh = useRef<THREE.InstancedMesh>(null)
  const boats = useMemo(() => {
    const r = series(19)
    return Array.from({ length: count }, (_, i) => ({ side: i % 2 ? 1 : -1, lane: (r() - 0.5) * 12, start: r(), speed: 0.6 + r() * 0.6, ring: 54 + r() * 12 }))
  }, [count])
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), n: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(2.2, 2.2, 2.2), up: new THREE.Vector3(0, 1, 0) }), [])
  useFrame(({ clock }) => {
    const m = mesh.current
    if (!m) return
    const t = still ? 0 : clock.elapsedTime
    boats.forEach((b, i) => {
      let heading: number
      if (look.shore === 'river') {
        // Out of sight under the island's plaza in the middle, so each boat keeps to its half.
        const along = b.side * (56 + ((b.start * 32 + t * b.speed) % 32))
        riverPoint(along, b.lane, tmp.p)
        riverPoint(along + b.side, b.lane, tmp.n)
        heading = Math.atan2(tmp.n.x - tmp.p.x, tmp.n.z - tmp.p.z) + Math.PI / 2
      } else {
        const a = b.start * TAU + (t * b.speed * b.side) / b.ring
        tmp.p.set(Math.sin(a) * b.ring, 0, Math.cos(a) * b.ring)
        heading = a + (b.side > 0 ? 0 : Math.PI)
      }
      tmp.p.y = 0.33 + (still ? 0 : Math.sin(t * 1.4 + i) * 0.06)
      tmp.q.setFromAxisAngle(tmp.up, heading)
      m.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s))
    })
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[thing('houseboat'), mat, count]} frustumCulled={false} />
}

/** Giant strips of film curling slowly round behind the island, their frames running. */
function FilmStrips({ glow, still }: { glow: string; still: boolean }) {
  const own = useOwn(() => {
    const strips = [0, 1, 2].map((j) => {
      const b = j * 2.1 + 0.5
      const pts = Array.from({ length: 7 }, (_, k) => {
        const a = b + k * 0.3
        const r = 50 + Math.sin(k * 1.3 + j) * 4
        return new THREE.Vector3(Math.sin(a) * r, 3.8 + j * 0.8 + Math.sin(k * 0.9 + j * 2) * 1.2, Math.cos(a) * r)
      })
      return ribbon(new THREE.CatmullRomCurve3(pts), 2, 160)
    })
    return {
      a: strips[0],
      b: strips[1],
      c: strips[2],
      mat: new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uGlow: { value: tone(glow) } },
        vertexShader: 'attribute float aT; varying vec2 vUv; varying float vT; void main() { vUv = uv; vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          varying vec2 vUv; varying float vT; uniform float uTime; uniform vec3 uGlow;
          ${HASH}
          void main() {
            float x = vUv.x - uTime * 0.22;
            float y = vUv.y;
            vec3 c = vec3(0.2, 0.15, 0.34);
            float a = 0.88;
            // Sprocket holes down both edges.
            float hx = fract(x * 4.0);
            float hole = step(0.3, hx) * step(hx, 0.7) * step(abs(abs(y - 0.5) - 0.415), 0.04);
            c = mix(c, mix(uGlow, vec3(1.0), 0.5), hole);
            // The frames: each its own colour, like a shot from a different film.
            float fx = fract(x);
            float inside = step(0.06, fx) * step(fx, 0.94) * step(0.2, y) * step(y, 0.8);
            vec3 pal = 0.6 + 0.4 * cos(6.2831 * (hash(vec2(floor(x), 3.0)) + vec3(0.0, 0.33, 0.67)));
            vec3 pic = mix(pal * 0.55, pal, smoothstep(0.2, 0.8, y));
            pic = mix(pic, vec3(1.0, 0.95, 0.85), smoothstep(0.14, 0.0, length(vec2(fx - 0.5, (y - 0.55) * 1.6))) * 0.6);
            c = mix(c, pic, inside);
            a *= smoothstep(0.0, 0.1, vT) * smoothstep(1.0, 0.9, vT);
            gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(2.2)), a);
            ${OUT}
          }`,
      }),
    }
  })
  const group = useRef<THREE.Group>(null)
  useFrame(({ clock }, dt) => {
    own.mat.uniforms.uTime.value = still ? 0 : clock.elapsedTime
    if (!still && group.current) group.current.rotation.y += dt * 0.015
  })
  return (
    <group ref={group}>
      {[own.a, own.b, own.c].map((g, i) => (
        <mesh key={i} geometry={g} material={own.mat} frustumCulled={false} />
      ))}
    </group>
  )
}

/** One poster afloat in the sky, turning gently to and fro. */
function FloatingPoster({ film, angle, y, still }: { film: Movie; angle: number; y: number; still: boolean }) {
  const own = useOwn(() => ({
    face: new THREE.MeshBasicMaterial({ map: posterTexture(film.posterUrl), toneMapped: false }),
    frame: new THREE.MeshBasicMaterial({ color: '#ffd36b', toneMapped: false, side: THREE.DoubleSide }),
  }))
  const group = useRef<THREE.Group>(null)
  const R = 30
  useFrame(({ clock }) => {
    const g = group.current
    if (!g) return
    const t = still ? 0 : clock.elapsedTime
    g.position.y = y + Math.sin(t * 0.5 + angle * 3) * 0.25
    g.rotation.y = angle + Math.PI + Math.sin(t * 0.35 + angle) * 0.3
  })
  return (
    <group ref={group} position={[Math.sin(angle) * R, y, Math.cos(angle) * R]}>
      <mesh material={own.frame} position-z={-0.03}>
        <planeGeometry args={[2.4, 3.5]} />
      </mesh>
      <mesh material={own.face}>
        <planeGeometry args={[2.2, 3.3]} />
      </mesh>
    </group>
  )
}

/** Posters of films showing in the city, the ones in its own languages first. */
function Posters({ city, still }: { city: string; still: boolean }) {
  const [films, setFilms] = useState<Movie[]>([])
  useEffect(() => {
    let on = true
    void cinemaApi
      .movies()
      .then((m) => on && setFilms(filmsFor(city, m).slice(0, 6)))
      .catch(() => undefined)
    return () => {
      on = false
    }
  }, [city])
  return (
    <>
      {films.map((f, i) => (
        <FloatingPoster key={f.id} film={f} angle={(i / Math.max(1, films.length)) * TAU + 1.3} y={2.7 + (i % 2) * 0.7} still={still} />
      ))}
    </>
  )
}

/** Everything behind the island, for the city on show. */
export default function Backdrop({ city, haze, glow, still, desktop }: { city: string; haze: string; glow: string; still: boolean; desktop: boolean }) {
  const look = LOOKS[city] ?? PLAIN_LOOK
  return (
    <>
      <Shore look={look} haze={haze} still={still} />
      <Skyline city={city} look={look} haze={haze} count={desktop ? 240 : 120} still={still} />
      <FarLandmarks look={look} haze={haze} />
      <Clouds count={desktop ? 9 : 5} glow={glow} still={still} />
      <Birds count={desktop ? 16 : 8} still={still} />
      {look.kites && <Kites count={desktop ? 10 : 5} haze={haze} still={still} />}
      {look.boats && <Boats count={desktop ? 5 : 2} look={look} haze={haze} still={still} />}
      {desktop && <FilmStrips glow={glow} still={still} />}
      {desktop && <Posters city={city} still={still} />}
    </>
  )
}

