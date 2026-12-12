import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useAura } from '../store/useAuraStore'
import { useFrame } from './cityFrame'

const HALF = 0.48

/** The way to the chosen shop: glowing arrows that run along the ground ahead of you. */
export default function RoutePath() {
  const route = useAura((s) => s.route)
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uLength: { value: 1 }, uShow: { value: 0 } },
        vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
          uniform float uTime;
          uniform float uLength;
          uniform float uShow;
          varying vec2 vAt; // x: -1..1 across, y: metres along
          void main() {
            float across = abs(vAt.x);
            float v = fract((vAt.y + across * 0.7) / 2.2 - uTime * 1.3);
            float arrow = smoothstep(0.0, 0.07, v) * (1.0 - smoothstep(0.3, 0.42, v)) * (1.0 - smoothstep(0.8, 0.95, across));
            float edge = smoothstep(0.86, 0.93, across) * (1.0 - smoothstep(0.97, 1.0, across));
            float ends = smoothstep(0.0, 3.0, vAt.y) * smoothstep(0.0, 1.0, uLength - vAt.y);
            vec3 c = mix(vec3(0.1, 0.95, 0.82), vec3(1.0, 0.72, 0.25), vAt.y / uLength);
            float a = (arrow * 0.8 + edge * 0.4 + 0.05) * ends * uShow;
            gl_FragColor = vec4(c * 0.85, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
    [],
  )
  useEffect(() => () => material.dispose(), [material])

  const geometry = useMemo(() => {
    if (!route || route.length < 2) return null
    const curve = new THREE.CatmullRomCurve3(route.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal', 0.5)
    const length = curve.getLength()
    const n = Math.max(2, Math.min(400, Math.ceil(length / 0.8)))
    const position: number[] = []
    const uv: number[] = []
    const index: number[] = []
    const p = new THREE.Vector3()
    const t = new THREE.Vector3()
    for (let i = 0; i <= n; i++) {
      curve.getPointAt(i / n, p)
      curve.getTangentAt(i / n, t)
      for (const s of [1, -1]) {
        position.push(p.x - t.z * HALF * s, 0.07, p.z + t.x * HALF * s)
        uv.push(s, (i / n) * length)
      }
      if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(index)
    material.uniforms.uLength.value = length
    material.uniforms.uShow.value = 0
    return g
  }, [route, material])
  useEffect(() => () => geometry?.dispose(), [geometry])

  useFrame(({ clock }, dt) => {
    const u = material.uniforms
    u.uTime.value = clock.elapsedTime
    u.uShow.value += (1 - u.uShow.value) * Math.min(1, dt * 3)
  })

  return geometry ? <mesh geometry={geometry} material={material} renderOrder={1} raycast={() => undefined} /> : null
}
