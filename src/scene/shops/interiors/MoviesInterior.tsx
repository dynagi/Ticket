import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useMats } from '../../materials'
import { BODY_FONT, canvasTexture, makeLabelTexture, makePosterTexture, makeSignTexture, type PosterMotif } from '../../signage'
import { mat4, seededRandom } from '../../utils'
import { Instances } from '../../world/Instances'
import { Panel, Person, useOwned } from '../kit'

// A looping "trailer": three short scenes (desert sunset, festival lights, monsoon rain) with fades,
// letterbox bars, grain and a vignette. All procedural, so no video file is needed.
const trailerVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
const trailerFragment = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  vec3 desert(vec2 uv, float t) {
    vec3 col = mix(vec3(1.0, 0.55, 0.25), vec3(0.35, 0.12, 0.25), uv.y);
    float sun = smoothstep(0.16, 0.15, length(uv - vec2(0.62, 0.42 + 0.05 * sin(t * 0.3))));
    col = mix(col, vec3(1.0, 0.9, 0.6), sun);
    float dune1 = 0.28 + 0.05 * sin(uv.x * 7.0 + t * 0.4);
    float dune2 = 0.18 + 0.04 * sin(uv.x * 11.0 - t * 0.7 + 1.0);
    col = mix(col, vec3(0.55, 0.25, 0.12), step(uv.y, dune1));
    col = mix(col, vec3(0.3, 0.12, 0.06), step(uv.y, dune2));
    // A rider crossing the dunes.
    vec2 c = uv - vec2(fract(t * 0.06) * 1.2 - 0.1, dune1 + 0.035);
    float camel = step(length(c * vec2(1.0, 1.6)), 0.03) + step(abs(c.x - 0.02), 0.006) * step(0.0, c.y) * step(c.y, 0.06);
    return mix(col, vec3(0.08, 0.03, 0.02), clamp(camel, 0.0, 1.0));
  }
  vec3 lights(vec2 uv, float t) {
    vec3 col = vec3(0.05, 0.02, 0.1);
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      vec2 p = vec2(0.1 + fi * 0.13, 0.5 + 0.25 * sin(t * 0.8 + fi * 1.7));
      float r = 0.05 + 0.03 * sin(t * 2.0 + fi);
      vec3 c = 0.5 + 0.5 * cos(vec3(0.0, 2.0, 4.0) + fi + t);
      col += c * smoothstep(r, 0.0, length(uv - p)) * 1.4;
    }
    return col;
  }
  vec3 rain(vec2 uv, float t) {
    vec3 col = mix(vec3(0.08, 0.16, 0.25), vec3(0.25, 0.4, 0.5), uv.y);
    float streak = step(0.985, hash(vec2(floor(uv.x * 120.0), floor(uv.y * 8.0 + t * 12.0))));
    col += streak * 0.5;
    float flash = step(0.97, hash(vec2(floor(t * 3.0), 3.0)));
    return col + flash * 0.4;
  }
  void main() {
    vec2 uv = vUv;
    float t = uTime;
    float scene = mod(floor(t / 5.0), 3.0);
    float local = mod(t, 5.0);
    vec3 col = scene < 0.5 ? desert(uv, t) : scene < 1.5 ? lights(uv, t) : rain(uv, t);
    col *= smoothstep(0.0, 0.5, local) * smoothstep(5.0, 4.5, local);
    col += (hash(uv * 400.0 + t) - 0.5) * 0.06;
    col *= 1.0 - 0.6 * pow(length(uv - 0.5) * 1.2, 2.0);
    col *= step(0.08, uv.y) * step(uv.y, 0.92);
    gl_FragColor = vec4(col * 1.4, 1.0);
  }
`

const FILMS: { title: string; tagline: string; top: string; bottom: string; accent: string; motif: PosterMotif }[] = [
  { title: 'Dil Ka Raja', tagline: 'A love story in the old city', top: '#8f1622', bottom: '#2a0a12', accent: '#ff8aa0', motif: 'heart' },
  { title: 'Monsoon Express', tagline: 'One train. One night. One chance.', top: '#27407a', bottom: '#0c1426', accent: '#8fc7ff', motif: 'train' },
  { title: 'The Last Maharaja', tagline: 'Every crown has a price', top: '#5b2a86', bottom: '#1a0b26', accent: '#f3c872', motif: 'crown' },
  { title: 'Chai & Chaos', tagline: 'A family comedy, served hot', top: '#e0731f', bottom: '#6e1e1a', accent: '#fff1c4', motif: 'wave' },
  { title: 'Rocket Raju', tagline: 'From the bazaar to the moon', top: '#1b1f3a', bottom: '#3b7fd1', accent: '#ffd27a', motif: 'rocket' },
  { title: 'Sitara', tagline: 'Born under a lucky star', top: '#0f3b3a', bottom: '#2f6f6a', accent: '#f6eadb', motif: 'moon' },
]

/** Raj Mahal Talkies: posters, a curtained screen running a trailer, plush seats, a box office and a popcorn cart. */
export default function MoviesInterior() {
  const m = useMats()
  const time = useMemo(() => ({ value: 0 }), [])
  const posterSet = useOwned(() =>
    Object.fromEntries(FILMS.map((f, i) => [`p${i}`, makePosterTexture({ ...f, credit: 'Now showing · Raj Mahal Talkies' })])),
  )
  const own = useOwned(() => {
    const stripes = canvasTexture(256, 64, (ctx, w, h) => {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? '#fbf3e6' : '#c0262d'
        ctx.fillRect((i * w) / 8, 0, w / 8, h)
      }
    })
    return {
      screen: new THREE.ShaderMaterial({ uniforms: { uTime: time }, vertexShader: trailerVertex, fragmentShader: trailerFragment, toneMapped: false }),
      velvet: new THREE.MeshStandardMaterial({ color: '#8f1622', roughness: 0.75 }),
      carpet: new THREE.MeshStandardMaterial({ color: '#6e1220', roughness: 1 }),
      seat: new THREE.MeshStandardMaterial({ color: '#a3182a', roughness: 0.7 }),
      stripes,
      cart: new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.6 }),
      glass: new THREE.MeshStandardMaterial({ color: '#fff4dc', transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false }),
      corn: new THREE.MeshStandardMaterial({ color: '#ffe08a', emissive: '#ffb84a', emissiveIntensity: 0.35, roughness: 0.9 }),
      booth: new THREE.MeshStandardMaterial({ color: '#5b1018', roughness: 0.7 }),
      showtimes: canvasTexture(512, 256, (ctx, w) => {
        ctx.fillStyle = '#120c08'
        ctx.fillRect(0, 0, w, 256)
        ctx.fillStyle = '#ffb02e'
        ctx.font = `600 34px ${BODY_FONT}`
        ctx.fillText('Today', 24, 46)
        ctx.font = `600 28px ${BODY_FONT}`
        ;['Dil Ka Raja   12:15  3:40  7:05', 'Rocket Raju   1:00  4:30  9:45', 'Sitara        2:20  6:00  10:30'].forEach((line, i) =>
          ctx.fillText(line, 24, 100 + i * 50),
        )
      }),
      boxOffice: makeLabelTexture({ text: 'Box Office · बॉक्स ऑफिस', color: '#fbebd0', background: '#8f1622', font: BODY_FONT, width: 640, height: 110 }),
      popcorn: makeLabelTexture({ text: 'Popcorn', color: '#c0262d', background: '#fbf3e6', width: 384, height: 96 }),
      title: makeSignTexture({ title: 'Raj Mahal Talkies', subtitle: 'Pick your seat in 3D before you book', accent: '#d2414b', width: 1024, height: 170 }),
      sphere: new THREE.SphereGeometry(1, 6, 5),
      box: new THREE.BoxGeometry(1, 1, 1),
    }
  })
  const posters = FILMS.map((_, i) => posterSet[`p${i}`])
  useFrame((_, dt) => {
    time.value += dt
  })

  const seats = useMemo(() => {
    const cushions: THREE.Matrix4[] = []
    const arms: THREE.Matrix4[] = []
    ;[-1.5, -0.55].forEach((z, row) => {
      const rise = row * 0.22
      for (let i = 0; i < 6; i++) {
        const x = -2.5 + i * 1.0
        cushions.push(mat4([x, 0.42 + rise, z], 0, [0.62, 0.14, 0.55]))
        cushions.push(mat4([x, 0.78 + rise, z + 0.27], -0.15, [0.62, 0.7, 0.12]))
        arms.push(mat4([x - 0.36, 0.55 + rise, z + 0.03], 0, [0.08, 0.06, 0.6]))
      }
      arms.push(mat4([-2.5 + 6 * 1.0 - 0.36, 0.55 + rise, z + 0.03], 0, [0.08, 0.06, 0.6]))
    })
    const rand = seededRandom(8)
    const corn = Array.from({ length: 70 }, () => mat4([(rand() - 0.5) * 0.7, rand() * 0.35, (rand() - 0.5) * 0.45], 0, 0.045))
    return { cushions, arms, corn }
  }, [])

  return (
    <group>
      <mesh position={[0, 0.01, 0.3]} rotation-x={-Math.PI / 2} material={own.carpet}>
        <planeGeometry args={[10.6, 9.6]} />
      </mesh>

      {/* Screen with curtains and a valance */}
      <mesh position={[0, 2.85, -4.96]} material={m.shade}>
        <planeGeometry args={[5.0, 2.7]} />
      </mesh>
      <mesh position={[0, 2.85, -4.94]} material={own.screen}>
        <planeGeometry args={[4.6, 2.3]} />
      </mesh>
      {[-1, 1].map((s) =>
        Array.from({ length: 5 }, (_, i) => (
          <mesh key={`${s}${i}`} position={[s * (2.55 + i * 0.16), 2.4, -4.85 + (i % 2) * 0.05]} material={own.velvet}>
            <cylinderGeometry args={[0.09, 0.11, 4.4, 10]} />
          </mesh>
        )),
      )}
      <mesh position={[0, 4.4, -4.8]} material={own.velvet}>
        <boxGeometry args={[7.4, 0.55, 0.2]} />
      </mesh>
      <mesh position={[0, 4.12, -4.68]} material={m.gold}>
        <boxGeometry args={[7.4, 0.05, 0.05]} />
      </mesh>
      <Panel map={own.title} size={[3.6, 0.6]} position={[0, 4.4, -4.68]} frame={false} glow={0.5} />

      {/* Two rows of seats facing the screen */}
      <Instances geometry={own.box} material={own.seat} matrices={seats.cushions} shadows={false} receive={false} />
      <Instances geometry={own.box} material={m.gold} matrices={seats.arms} shadows={false} receive={false} />
      <mesh position={[0, 0.11, -0.55]} material={m.wood}>
        <boxGeometry args={[6.4, 0.22, 0.9]} />
      </mesh>

      {/* Poster walls */}
      {posters.map((tex, i) => {
        const left = i < 3
        const z = -3.4 + (i % 3) * 1.6
        return (
          <Panel key={i} map={tex} size={[1.2, 1.8]} position={[left ? -5.55 : 5.55, 2.5, z]} rotationY={left ? Math.PI / 2 : -Math.PI / 2} />
        )
      })}

      {/* Box office kiosk */}
      <group position={[-4.3, 0, 2.3]} rotation-y={0.6}>
        <mesh position={[0, 1.1, 0]} material={own.booth}>
          <boxGeometry args={[1.5, 2.2, 1.1]} />
        </mesh>
        <mesh position={[0, 1.35, 0.56]} material={m.shade}>
          <planeGeometry args={[0.9, 0.6]} />
        </mesh>
        <mesh position={[0, 1.0, 0.68]} material={m.gold}>
          <boxGeometry args={[1.1, 0.05, 0.25]} />
        </mesh>
        <Panel map={own.boxOffice} size={[1.5, 0.26]} position={[0, 2.38, 0.56]} frame={false} glow={0.5} />
        <Panel map={own.showtimes} size={[1.2, 0.6]} position={[0, 0.55, 0.56]} frame={false} glow={0.8} />
        <Person position={[0, 0, -0.1]} cloth="#2a160b" wear={null} skin="#c68642" />
      </group>

      {/* Popcorn cart */}
      <group position={[4.3, 0, 2.0]} rotation-y={-0.6}>
        <mesh position={[0, 0.55, 0]} material={own.cart}>
          <boxGeometry args={[1.1, 0.8, 0.7]} />
        </mesh>
        <mesh position={[0, 1.27, 0]} material={own.glass}>
          <boxGeometry args={[0.9, 0.62, 0.6]} />
        </mesh>
        <group position={[0, 1.0, 0]}>
          <Instances geometry={own.sphere} material={own.corn} matrices={seats.corn} shadows={false} receive={false} />
        </group>
        <mesh position={[0, 1.65, 0]} material={own.cart}>
          <coneGeometry args={[0.75, 0.3, 4, 1]} />
        </mesh>
        <Panel map={own.popcorn} size={[0.8, 0.2]} position={[0, 0.7, 0.36]} frame={false} />
        {[-0.45, 0.45].map((x) => (
          <mesh key={x} position={[x, 0.15, 0.36]} rotation-z={Math.PI / 2} material={m.iron}>
            <cylinderGeometry args={[0.15, 0.15, 0.06, 14]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}
