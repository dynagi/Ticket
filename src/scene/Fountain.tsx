import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MAST_TOP } from './world/layout'
import { useMats } from './materials'
import { Finial } from './parts'
import { latheGeo, useCastShadows, useDisposeOnUnmount } from './utils'

const waterVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const poolFragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uLight;
  uniform vec3 uSun;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x);
    float ripple = sin(r * 28.0 - uTime * 2.4) * 0.5 + 0.5;
    float swirl = sin(r * 13.0 + a * 3.0 - uTime * 1.3) * 0.5 + 0.5;
    vec3 col = mix(uDeep, uLight, (ripple * 0.6 + swirl * 0.4) * 0.5 + 0.15 * (1.0 - r));
    float glint = pow(max(0.0, sin(a * 5.0 + uTime * 0.7) * sin(r * 20.0 - uTime * 2.0)), 12.0);
    col += uSun * glint * 0.9;
    gl_FragColor = vec4(col, 0.93);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const fallFragment = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    float streak = sin(vUv.x * 180.0 + sin(vUv.x * 37.0) * 3.0) * 0.5 + 0.5;
    float flow = fract(vUv.y * 3.0 + uTime * 1.6);
    float a = (0.25 + 0.35 * streak) * (0.6 + 0.4 * flow) * smoothstep(0.0, 0.15, vUv.y);
    vec3 col = mix(vec3(0.75, 0.9, 0.92), vec3(1.0, 0.95, 0.85), streak * flow);
    gl_FragColor = vec4(col, a * 0.6);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Octagonal two-tier fountain at the heart of the plaza, with the festival mast rising from it. */
export default function Fountain() {
  const m = useMats()
  const root = useRef<THREE.Group>(null)
  useCastShadows(root)

  const own = useMemo(() => {
    const time = { value: 0 }
    const pool = () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: time,
          uDeep: { value: new THREE.Color('#0f4c5c') },
          uLight: { value: new THREE.Color('#7fd3d6') },
          uSun: { value: new THREE.Color('#ffd29a') },
        },
        vertexShader: waterVertex,
        fragmentShader: poolFragment,
        transparent: true,
      })
    return {
      time,
      poolLow: pool(),
      poolHigh: pool(),
      fall: new THREE.ShaderMaterial({
        uniforms: { uTime: time },
        vertexShader: waterVertex,
        fragmentShader: fallFragment,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      jet: new THREE.MeshBasicMaterial({ color: '#e9fbff', transparent: true, opacity: 0.45, depthWrite: false }),
    }
  }, [])
  useDisposeOnUnmount({ a: own.poolLow, b: own.poolHigh, c: own.fall, d: own.jet })

  useFrame((_, dt) => {
    own.time.value += dt
  })

  const bowl = latheGeo('fountain-bowl', [
    [0, 0], [0.55, 0], [1.15, 0.22], [1.48, 0.5], [1.52, 0.6], [1.38, 0.6], [1.1, 0.35], [0, 0.32],
  ])

  return (
    <group ref={root}>
      {/* Lower basin */}
      <mesh position={[0, 0.35, 0]} rotation-y={Math.PI / 8} material={m.carvedDouble}>
        <cylinderGeometry args={[3.1, 3.2, 0.7, 8, 1, true]} />
      </mesh>
      <mesh position={[0, 0.72, 0]} rotation={[Math.PI / 2, 0, Math.PI / 8]} material={m.carved}>
        <torusGeometry args={[3.08, 0.16, 6, 8]} />
      </mesh>
      <mesh position={[0, 0.6, 0]} rotation-x={-Math.PI / 2} material={own.poolLow}>
        <circleGeometry args={[3.0, 48]} />
      </mesh>

      {/* Pedestal and upper bowl */}
      <mesh position={[0, 1.4, 0]} material={m.carved}>
        <cylinderGeometry args={[0.4, 0.6, 1.6, 12]} />
      </mesh>
      <mesh position={[0, 2.0, 0]} geometry={bowl} material={m.carvedDouble} />
      <mesh position={[0, 2.5, 0]} rotation-x={-Math.PI / 2} material={own.poolHigh}>
        <circleGeometry args={[1.38, 32]} />
      </mesh>
      <mesh position={[0, 1.56, 0]} material={own.fall}>
        <cylinderGeometry args={[1.5, 1.85, 1.9, 40, 1, true]} />
      </mesh>
      <mesh position={[0, 2.95, 0]} material={own.jet}>
        <coneGeometry args={[0.12, 0.9, 10, 1, true]} />
      </mesh>

      {/* Festival mast */}
      <mesh position={[0, (2.5 + MAST_TOP[1] + 1) / 2, 0]} material={m.wood}>
        <cylinderGeometry args={[0.08, 0.13, MAST_TOP[1] + 1 - 2.5, 8]} />
      </mesh>
      <Finial position={[0, MAST_TOP[1] + 1.05, 0]} scale={1.3} />
    </group>
  )
}
