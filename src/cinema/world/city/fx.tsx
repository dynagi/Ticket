import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { makeBeam } from '../parts'
import { series } from './kit'

// The evening over the city ring: fireworks when a city comes to the front, sparks as its monument
// locks into place, sky lanterns drifting up behind the islands, and searchlights sweeping the sky.

const BURSTS = 8
const EACH = 90
const LIFE = 1.7

/** Ask for a burst of light: where, what colour, how far it spreads. */
export const fx = { burst: (_at: THREE.Vector3, _colour: string, _spread = 1) => {} }

/** Fireworks and sparks, all from one pool of points. */
export function Fireworks({ still, few }: { still: boolean; few: boolean }) {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const { geometry, material } = useMemo(() => {
    const n = BURSTS * EACH
    const dir = new Float32Array(n * 3)
    const which = new Float32Array(n)
    const seed = new Float32Array(n)
    const r = series(31)
    for (let i = 0; i < n; i++) {
      // Evenly over a sphere, a little flattened, like a real shell.
      const u = r() * 2 - 1
      const a = r() * Math.PI * 2
      const s = Math.sqrt(1 - u * u)
      dir.set([Math.cos(a) * s, u * 0.85, Math.sin(a) * s], i * 3)
      which[i] = Math.floor(i / EACH)
      seed[i] = r()
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    geometry.setAttribute('aDir', new THREE.BufferAttribute(dir, 3))
    geometry.setAttribute('aBurst', new THREE.BufferAttribute(which, 1))
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uStart: { value: new Array(BURSTS).fill(-99) },
        uOrigin: { value: Array.from({ length: BURSTS }, () => new THREE.Vector3()) },
        uColour: { value: Array.from({ length: BURSTS }, () => new THREE.Vector3(1, 1, 1)) },
        uSpread: { value: new Array(BURSTS).fill(1) },
        uScale: { value: 400 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aDir; attribute float aBurst; attribute float aSeed;
        uniform float uTime, uScale; uniform float uStart[${BURSTS}]; uniform vec3 uOrigin[${BURSTS}]; uniform vec3 uColour[${BURSTS}]; uniform float uSpread[${BURSTS}];
        varying vec3 vC; varying float vA;
        void main() {
          int i = int(aBurst + 0.5);
          float t = uTime - uStart[i];
          if (t < 0.0 || t > ${LIFE.toFixed(2)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
          float s = uSpread[i] * (0.55 + 0.45 * aSeed);
          vec3 p = uOrigin[i] + aDir * s * (1.0 - exp(-t * 2.6)) * 1.15 - vec3(0.0, 0.42 * t * t * uSpread[i], 0.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float k = 1.0 - t / ${LIFE.toFixed(2)};
          vA = k * k * (0.7 + 0.3 * sin(t * 30.0 + aSeed * 40.0));
          vC = mix(uColour[i], vec3(1.0, 0.95, 0.85), exp(-t * 4.0) * 0.8);
          gl_PointSize = (0.05 + 0.03 * uSpread[i]) * uScale / -mv.z * (0.6 + 0.4 * k);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.05, d) * vA;
          if (a < 0.01) discard;
          // Bright enough to bloom.
          gl_FragColor = vec4(pow(vC, vec3(2.2)) * 2.4, a);
          #include <colorspace_fragment>
        }`,
    })
    return { geometry, material }
  }, [])
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )
  const next = useRef(0)
  const clock = useRef(0)
  useEffect(() => {
    fx.burst = (at, colour, spread = 1) => {
      if (still) return
      const u = material.uniforms
      const i = next.current
      next.current = (i + 1) % (few ? Math.min(4, BURSTS) : BURSTS)
      u.uStart.value[i] = clock.current
      u.uOrigin.value[i].copy(at)
      const c = new THREE.Color(colour)
      u.uColour.value[i].set(...c.convertLinearToSRGB().toArray())
      u.uSpread.value[i] = spread
    }
    return () => void (fx.burst = () => {})
  }, [material, still, few])
  useFrame(({ clock: c }) => {
    clock.current = c.elapsedTime
    material.uniforms.uTime.value = c.elapsedTime
    material.uniforms.uScale.value = (gl.domElement.height / 2) * camera.projectionMatrix.elements[5]
  })
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={8} />
}

/** Sky lanterns rising slowly behind the islands. */
export function Lanterns({ count, still }: { count: number; still: boolean }) {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const { geometry, material } = useMemo(() => {
    const r = series(17)
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2
      const d = 13 + r() * 14
      pos.set([Math.cos(a) * d, r() * 14, Math.sin(a) * d - 4], i * 3)
      seed[i] = r()
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uScale: { value: 400 } },
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime, uScale; varying float vF;
        void main() {
          vec3 p = position;
          p.y = mod(p.y + uTime * (0.25 + aSeed * 0.25), 16.0) - 1.0;
          p.x += sin(uTime * 0.3 + aSeed * 20.0) * 0.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vF = (0.75 + 0.25 * sin(uTime * (3.0 + aSeed * 4.0) + aSeed * 30.0)) * smoothstep(-1.0, 1.0, p.y) * smoothstep(15.0, 11.0, p.y);
          gl_PointSize = 0.65 * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vF;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          // A paper lantern: taller than wide, brightest at its foot where the flame is.
          float body = smoothstep(0.5, 0.42, max(abs(q.x) * 1.6, abs(q.y)));
          float halo = smoothstep(0.5, 0.0, length(q)) * 0.35;
          float a = max(body, halo) * vF;
          if (a < 0.01) discard;
          vec3 c = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.85, 0.45), smoothstep(-0.3, 0.35, q.y)) * (1.3 + body * 0.9);
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    })
    return { geometry, material }
  }, [count])
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )
  useFrame(({ clock }) => {
    material.uniforms.uTime.value = still ? 0 : clock.elapsedTime
    material.uniforms.uScale.value = (gl.domElement.height / 2) * camera.projectionMatrix.elements[5]
  })
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={-2} />
}

/** Searchlights behind the ring, sweeping the evening sky. */
export function Searchlights({ still, few }: { still: boolean; few: boolean }) {
  const group = useRef<THREE.Group>(null)
  const own = useMemo(
    () => ({
      gold: makeBeam('#ffbf3d', 0.3),
      violet: makeBeam('#8a5cff', 0.32),
      // Narrow at the lamp, which is where the beam is brightest.
      cone: new THREE.CylinderGeometry(0.18, 2.2, 26, 24, 1, true).translate(0, -13, 0).rotateX(Math.PI),
    }),
    [],
  )
  useEffect(() => () => Object.values(own).forEach((o) => o.dispose()), [own])
  const lights = few ? [-11, 11] : [-17, -7, 7, 17]
  useFrame(({ clock }) => {
    const t = still ? 0 : clock.elapsedTime
    group.current?.children.forEach((o, i) => {
      o.rotation.z = Math.sin(t * (0.23 + i * 0.05) + i * 1.7) * 0.45 - Math.sign(lights[i]) * 0.12
      o.rotation.x = -0.18 + Math.sin(t * 0.17 + i) * 0.12
    })
  })
  return (
    <group ref={group}>
      {lights.map((x, i) => (
        <mesh key={x} position={[x, -0.5, -12]} geometry={own.cone} material={i % 2 ? own.violet : own.gold} renderOrder={-4} />
      ))}
    </group>
  )
}
