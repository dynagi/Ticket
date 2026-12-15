// The evening outside the terminal: a graded sky, a low sun, a line of city on the horizon, and the
// same sky handed to the renderer as an environment so brass, glass and polished stone have
// something to reflect. All painted here, so nothing is fetched.

import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'

const SKY_SHADER = {
  uniforms: {
    high: { value: new THREE.Color('#0d1b33') },
    low: { value: new THREE.Color('#2a2740') },
    band: { value: new THREE.Color('#d98a52') },
  },
  vertexShader: `
    varying vec3 vWorld;
    void main() {
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 high; uniform vec3 low; uniform vec3 band;
    varying vec3 vWorld;
    void main() {
      float h = clamp(normalize(vWorld).y, -1.0, 1.0);
      // Night blue overhead, falling through to a narrow warm band right at the horizon, and
      // darker again below it so the ground end of the world is not a wall of orange.
      vec3 col = mix(band, high, smoothstep(0.0, 0.32, h));
      col = mix(low, col, smoothstep(-0.14, 0.015, h));
      // A touch of glow where the sun went down, off to one side.
      float sun = pow(max(0.0, dot(normalize(vec3(vWorld.x, 0.0, vWorld.z)), normalize(vec3(-0.55, 0.0, -0.84)))), 7.0);
      col += vec3(0.30, 0.13, 0.03) * sun * (1.0 - smoothstep(0.0, 0.22, abs(h)));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
}

/** The sky dome, far enough out to sit behind the whole airfield. */
export function DuskSky({ radius = 900 }: { radius?: number }) {
  const mat = useMemo(
    () => new THREE.ShaderMaterial({ ...SKY_SHADER, uniforms: THREE.UniformsUtils.clone(SKY_SHADER.uniforms), side: THREE.BackSide, depthWrite: false, fog: false }),
    [],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[radius, 32, 20]} />
    </mesh>
  )
}

/**
 * Renders the same gradient once into a cube map and hands it to the scene, so every metal and
 * every pane of glass has a sky in it. Nothing is downloaded and it is built one time.
 */
export function SkyLight() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const sky = new THREE.Scene()
    const mat = new THREE.ShaderMaterial({ ...SKY_SHADER, uniforms: THREE.UniformsUtils.clone(SKY_SHADER.uniforms), side: THREE.BackSide, depthWrite: false })
    sky.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), mat))
    const pmrem = new THREE.PMREMGenerator(gl)
    const target = pmrem.fromScene(sky, 0.04)
    const was = scene.environment
    scene.environment = target.texture
    return () => {
      scene.environment = was
      target.dispose()
      pmrem.dispose()
      mat.dispose()
      sky.children.forEach((c) => c instanceof THREE.Mesh && c.geometry.dispose())
    }
  }, [gl, scene])
  return null
}

/** A city on the horizon: towers in two depths, so the skyline has some air in it. */
export function Skyline({ z, mats }: { z: number; mats: { dark: THREE.Material } }) {
  const towers = useMemo(
    () =>
      Array.from({ length: 64 }, (_, i) => ({
        x: -620 + i * 19.5 + ((i * 37) % 11),
        h: 14 + ((i * 53) % 46),
        w: 10 + ((i * 29) % 9),
        far: i % 3 === 0,
      })),
    [],
  )
  const near = useMemo(() => new THREE.MeshBasicMaterial({ color: '#1a2334', fog: false }), [])
  const far = useMemo(() => new THREE.MeshBasicMaterial({ color: '#243049' }), [])
  useEffect(() => () => [near, far].forEach((m) => m.dispose()), [near, far])
  return (
    <group position={[0, 0, z]}>
      {towers.map((t, i) => (
        <mesh key={i} position={[t.x, t.h / 2, t.far ? -70 : 0]} material={t.far ? far : near}>
          <boxGeometry args={[t.w, t.h, 8]} />
        </mesh>
      ))}
      <mesh position={[0, -1, 20]} rotation-x={-Math.PI / 2} material={mats.dark}>
        <planeGeometry args={[1400, 40]} />
      </mesh>
    </group>
  )
}
