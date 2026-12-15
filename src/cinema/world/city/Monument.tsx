import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Landmark } from '../../../data/cinema/types'
import { tone } from '../parts'
import { Kit, series } from './kit'
import { BY_WATER, monument } from './monuments'

// A monument as it is drawn on its island: lit by the evening, assembling itself piece by piece when
// its city comes to the front, washed with a slow light show while it is there, and with a little
// life around it: boats in the harbour, taxis on the bridge, pigeons round the minarets, fishing nets
// dipping into the backwater.

/** Paint for the monuments. Colours come with each part; lamps and lit windows glow past white, for the bloom. */
export function makeStone() {
  return new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms: { uBuild: { value: 1 }, uShow: { value: 0 }, uTime: { value: 0 }, uHover: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aGlow;
      attribute float aPiece;
      uniform float uBuild;
      varying vec3 vC, vN, vW;
      varying float vGlow, vY;
      void main() {
        // Each part drops into place in its turn; parts whose turn has not come are not drawn.
        float k = smoothstep(aPiece * 0.8, aPiece * 0.8 + 0.2, uBuild);
        if (k <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 p = position;
        p.y += (1.0 - k) * (1.6 + aPiece * 1.6);
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
        #endif
        vec4 w = m * vec4(p, 1.0);
        vW = w.xyz;
        vY = position.y;
        vC = color;
        vGlow = aGlow * k;
        vN = normalize(mat3(m) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uShow, uTime, uHover;
      varying vec3 vC, vN, vW;
      varying float vGlow, vY;
      void main() {
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        // Warm evening light from the front left, a cool sky above, darker near the ground.
        float sun = max(0.0, dot(n, normalize(vec3(-0.45, 0.7, 0.6))));
        float sky = 0.5 + 0.5 * n.y;
        vec3 c = vC * (0.48 + 0.5 * sun + 0.14 * sky);
        c *= 0.76 + 0.24 * smoothstep(0.0, 1.4, vY);
        c += vec3(1.0, 0.85, 0.6) * pow(1.0 - abs(n.z), 3.0) * 0.06;
        // The light show: bands of colour sweeping across the face of the city in front.
        // A soft wash of colour that changes slowly, and thin bright lines sweeping across it.
        vec3 hue = 0.6 + 0.4 * cos(6.2831 * (uTime * 0.05 + vW.y * 0.08 + vec3(0.0, 0.33, 0.67)));
        float face = max(0.0, n.z);
        c = mix(c, c * hue * 1.15, uShow * face * 0.2);
        float line = smoothstep(0.93, 1.0, sin(vW.x * 3.2 + vW.y * 1.4 - uTime * 2.6));
        c += hue * line * uShow * face * 0.22;
        c += vec3(1.0, 0.86, 0.62) * uHover * 0.1;
        vec3 lin = pow(clamp(c, 0.0, 1.0), vec3(2.2));
        // Lamps and lit windows, a little unsteady, bright enough to bloom.
        lin += vec3(1.0, 0.74, 0.38) * vGlow * (0.92 + 0.08 * sin(uTime * 3.1 + vW.x * 7.0 + vW.z * 5.0));
        gl_FragColor = vec4(lin, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}

/** The water a harbour, river or backwater city's island is set in. */
function Water({ colour, still }: { colour: string; still: boolean }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uColour: { value: tone(colour) }, uTime: { value: 0 } },
        vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          varying vec2 vP; uniform vec3 uColour; uniform float uTime;
          void main() {
            float r = length(vP);
            float wave = sin(vP.x * 9.0 + uTime * 1.6) * sin(vP.y * 7.0 - uTime * 1.2) + sin((vP.x + vP.y) * 13.0 - uTime * 2.1) * 0.5;
            vec3 c = mix(uColour * 0.88, uColour * 1.1 + 0.04, smoothstep(-0.8, 1.4, wave));
            c = mix(c, vec3(0.93, 0.97, 1.0), smoothstep(2.2, 2.38, r) * 0.6);
            vec3 lin = pow(clamp(c, 0.0, 1.0), vec3(2.2));
            // Glints of evening light on the ripples.
            lin += vec3(1.0, 0.85, 0.6) * pow(max(0.0, wave - 0.95), 3.0) * 1.6;
            gl_FragColor = vec4(lin, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [colour],
  )
  useEffect(() => () => mat.dispose(), [mat])
  useFrame(({ clock }) => void (mat.uniforms.uTime.value = still ? 0 : clock.elapsedTime))
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.012} material={mat}>
      <circleGeometry args={[2.38, 48]} />
    </mesh>
  )
}

const made = new Map<string, THREE.BufferGeometry>()
const once = (name: string, build: (k: Kit) => void) => {
  let g = made.get(name)
  if (!g) {
    const k = new Kit().at(1)
    build(k)
    g = k.done()
    made.set(name, g)
  }
  return g
}
const boat = () =>
  once('boat', (k) => {
    k.paint('#f4efe4').block(0.42, 0.08, 0.15, 0, 0, 0)
    k.paint('#2d6fb3').block(0.43, 0.025, 0.16, 0, 0.06, 0)
    k.paint('#f6f2ea').block(0.18, 0.09, 0.11, -0.04, 0.08, 0)
    k.paint(LAMP_HOT, 1.8).block(0.03, 0.03, 0.03, 0.2, 0.09, 0)
  })
const LAMP_HOT = '#fff1c9'
const taxi = () =>
  once('taxi', (k) => {
    k.paint('#f6c518').block(0.16, 0.05, 0.075, 0, 0, 0)
    k.paint('#f6c518').block(0.09, 0.04, 0.07, -0.01, 0.05, 0)
    k.paint('#ffe7a0', 1.6).block(0.01, 0.02, 0.05, 0.081, 0.02, 0)
  })
const bird = () =>
  once('bird', (k) => {
    k.paint('#e8e4de').put(new THREE.ConeGeometry(0.035, 0.12, 3), [0, 0, 0], [0, 0, -Math.PI / 2], [1, 0.35, 1])
    k.paint('#d4cfc8').put(new THREE.BoxGeometry(0.16, 0.006, 0.05), [0, 0.01, 0])
  })

/** Boats crossing the harbour in front of the Gateway. */
function Boats({ material, still }: { material: THREE.Material; still: boolean }) {
  const refs = useRef<(THREE.Mesh | null)[]>([])
  useFrame(({ clock }) => {
    const t = still ? 0 : clock.elapsedTime
    refs.current.forEach((m, i) => {
      if (!m) return
      const a = t * (0.12 + i * 0.03) + i * 2.1
      m.position.set(Math.sin(a) * (1.1 + i * 0.25), 0.02 + Math.sin(t * 2 + i) * 0.012, 1.45 + Math.cos(a) * 0.25 + i * 0.12)
      m.rotation.y = -Math.cos(a) * 0.4 + (Math.cos(a) > 0 ? 0 : Math.PI)
      m.rotation.z = Math.sin(t * 1.7 + i) * 0.04
    })
  })
  return (
    <>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(m) => void (refs.current[i] = m)} geometry={boat()} material={material} />
      ))}
    </>
  )
}

/** Kolkata's yellow taxis crossing the bridge both ways. */
function Taxis({ material, still }: { material: THREE.Material; still: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const n = 10
  const at = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), turn: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), one: new THREE.Vector3(1, 1, 1), p: new THREE.Vector3() }), [])
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const t = still ? 0 : clock.elapsedTime
    for (let i = 0; i < n; i++) {
      const way = i % 2 ? 1 : -1
      const x = ((((i * 0.47 + t * 0.32 * (0.85 + (i % 3) * 0.1)) % 4.4) + 4.4) % 4.4) - 2.2
      at.p.set(x * way, 0.37, way * 0.13)
      m.setMatrixAt(i, at.m.compose(at.p, way > 0 ? at.q.identity() : at.turn, at.one))
    }
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[taxi(), material, n]} frustumCulled={false} />
}

/** Pigeons wheeling round the Charminar. */
function Pigeons({ material, still }: { material: THREE.Material; still: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const n = 14
  const birds = useMemo(() => {
    const r = series(21)
    return Array.from({ length: n }, () => ({ r: 1.2 + r() * 0.9, y: 2.0 + r() * 1.5, a: r() * Math.PI * 2, v: 0.35 + r() * 0.3, f: r() * 6 }))
  }, [])
  const at = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), s: new THREE.Vector3(), p: new THREE.Vector3() }), [])
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const t = still ? 0 : clock.elapsedTime
    birds.forEach((b, i) => {
      const a = b.a + t * b.v
      at.p.set(Math.cos(a) * b.r, b.y + Math.sin(t * 0.7 + b.f) * 0.15, Math.sin(a) * b.r)
      at.q.setFromEuler(at.e.set(0, -a, 0))
      at.s.set(1, 1 + Math.sin(t * 14 + b.f) * 0.8, 1)
      m.setMatrixAt(i, at.m.compose(at.p, at.q, at.s))
    })
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[bird(), material, n]} frustumCulled={false} />
}

/** Kochi's Chinese fishing nets: a long boom on a pivot, the square net hung from its tip, dipping and rising. */
function Nets({ material, still }: { material: THREE.Material; still: boolean }) {
  const refs = useRef<(THREE.Group | null)[]>([])
  const boom = useMemo(
    () =>
      once('net-boom', (k) => {
        k.paint('#6e4f33')
        k.beam([0, 0, -0.35], [0, 0.55, 1.35], 0.05)
        k.beam([0.25, 0, 0], [0, 0.55, 1.35], 0.03)
        k.beam([-0.25, 0, 0], [0, 0.55, 1.35], 0.03)
        k.beam([0, 0.55, 1.35], [0.42, 0.1, 1.55], 0.02)
        k.beam([0, 0.55, 1.35], [-0.42, 0.1, 1.55], 0.02)
        k.beam([0, 0.55, 1.35], [0.42, 0.1, 1.15], 0.02)
        k.beam([0, 0.55, 1.35], [-0.42, 0.1, 1.15], 0.02)
        // The stones that counterweight it, hung on ropes at the back.
        k.paint('#8b8378')
        for (const x of [-0.08, 0.08]) k.block(0.09, 0.09, 0.09, x, -0.25, -0.4)
      }),
    [],
  )
  const { net, line } = useMemo(() => {
    const pts: number[] = []
    const s = 0.42
    for (let i = 0; i <= 6; i++) {
      const u = -s + (i / 6) * s * 2
      pts.push(u, 0.1, 1.35 - s, u, 0.1 - 0.12 * (1 - (u / s) ** 2), 1.35 + s)
      pts.push(-s, 0.1, 1.35 + u, s, 0.1, 1.35 + u)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return { net: g, line: new THREE.LineBasicMaterial({ color: '#4a3a2c', transparent: true, opacity: 0.8 }) }
  }, [])
  useEffect(
    () => () => {
      net.dispose()
      line.dispose()
    },
    [net, line],
  )
  useFrame(({ clock }) => {
    const t = still ? 0 : clock.elapsedTime
    refs.current.forEach((g, i) => {
      if (g) g.rotation.x = 0.1 + Math.sin(t * 0.45 + i * 2.1) * 0.22
    })
  })
  return (
    <>
      {[-1.1, 0, 1.1].map((x, i) => (
        <group key={x} position={[x, 0.32, -0.35]} ref={(g) => void (refs.current[i] = g)}>
          <mesh geometry={boom} material={material} />
          <lineSegments geometry={net} material={line} />
        </group>
      ))}
    </>
  )
}

/** The monument, sized to its island, with its water and its life. */
export default function Monument({ kind, material, still }: { kind: Landmark; material: THREE.ShaderMaterial; still: boolean }) {
  const geometry = monument(kind)
  const fit = useMemo(() => {
    const b = geometry.boundingBox!
    const size = b.getSize(new THREE.Vector3())
    return Math.min(3.9 / size.x, 2.4 / size.y, 1)
  }, [geometry])
  const water = BY_WATER[kind]
  return (
    <>
      {water && <Water colour={water} still={still} />}
      <group scale={fit} position-z={kind === 'bridge' || kind === 'nets' ? 0 : 0.3}>
        <mesh geometry={geometry} material={material} />
        {kind === 'gateway' && <Boats material={material} still={still} />}
        {kind === 'bridge' && <Taxis material={material} still={still} />}
        {kind === 'charminar' && <Pigeons material={material} still={still} />}
        {kind === 'nets' && <Nets material={material} still={still} />}
      </group>
    </>
  )
}
