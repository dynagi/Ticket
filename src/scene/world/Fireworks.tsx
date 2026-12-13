import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { cine } from '../../intro/live'
import { seededRandom } from '../../city/random'
import { dayLive } from '../../store/useDayNight'
import { useFrame } from '../cityFrame'
import { useDisposeOnUnmount } from '../utils'

const SHELLS = 16
const SPARKS = 130

/**
 * Fireworks over the palace: now and then on any night, and all at once for the film's ending.
 * One draw, and every spark's path is worked out by the graphics card.
 */
export default function Fireworks() {
  const ref = useRef<THREE.Points>(null)
  const own = useMemo(() => {
    const rand = seededRandom(1947)
    const n = SHELLS * SPARKS
    const way = new Float32Array(n * 3)
    const shell = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) {
      const y = rand() * 2 - 1
      const a = rand() * Math.PI * 2
      const s = Math.sqrt(1 - y * y)
      const speed = 0.8 + rand() * 0.25
      way.set([Math.cos(a) * s * speed, y * speed, Math.sin(a) * s * speed], i * 3)
      shell.set([Math.floor(i / SPARKS), rand()], i * 2)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(way, 3))
    geometry.setAttribute('aShell', new THREE.BufferAttribute(shell, 2))
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPower: { value: 0 }, uSize: { value: 800 } },
      vertexShader: /* glsl */ `
        attribute vec2 aShell;
        uniform float uTime;
        uniform float uPower;
        uniform float uSize;
        varying vec3 vColor;
        float h(float n) { return fract(sin(n * 91.7) * 43758.5); }
        vec3 hue(float t) { return 0.55 + 0.45 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67))); }
        void main() {
          float id = aShell.x;
          float period = 3.1 + h(id + 1.0) * 2.2;
          float turn = uTime / period + h(id + 2.0);
          float n = floor(turn);
          float t = fract(turn) * period;
          float seed = id * 17.0 + n * 3.0;
          vec3 at = vec3((h(seed) - 0.5) * 210.0, 84.0 + h(seed + 1.0) * 62.0, -110.0 - h(seed + 2.0) * 130.0);
          float reach = 24.0 + h(seed + 3.0) * 22.0;
          float rise = 0.75;
          vec3 p;
          float bright;
          if (t < rise) {
            // The shell climbs, trailing a few sparks.
            float k = t / rise - aShell.y * 0.12;
            p = vec3(at.x, at.y * (1.0 - (1.0 - k) * (1.0 - k)), at.z);
            bright = aShell.y < 0.1 && k > 0.0 ? 0.9 : 0.0;
          } else {
            float s = t - rise;
            float open = 1.0 - exp(-s * 2.6);
            p = at + position * reach * open - vec3(0.0, s * s * 2.6, 0.0);
            bright = exp(-s * 1.35) * 5.5 * (0.55 + 0.45 * sin(s * 34.0 + aShell.y * 60.0) * smoothstep(0.5, 1.4, s) + 0.3);
          }
          bright *= step(h(seed + 5.0), uPower);
          vec3 base = hue(h(seed + 4.0));
          vColor = (aShell.y > 0.82 ? vec3(1.0, 0.85, 0.6) : base) * bright;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = bright < 0.02 ? 0.0 : uSize * 1.9 / -mv.z;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vColor * pow(max(0.0, 1.0 - d), 1.6), 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    return { geometry, material }
  }, [])
  useDisposeOnUnmount(own)
  useFrame(({ clock, gl }) => {
    const t = clock.elapsedTime
    const u = own.material.uniforms
    // A short show every minute and a half.
    const show = t % 90 > 70 ? 0.4 : 0
    u.uPower.value = (cine.on ? cine.fireworks : show) * THREE.MathUtils.smoothstep(dayLive.glow, 0.7, 1)
    u.uTime.value = t
    u.uSize.value = gl.domElement.height
    if (ref.current) ref.current.visible = u.uPower.value > 0.01
  })
  return <points ref={ref} geometry={own.geometry} material={own.material} frustumCulled={false} raycast={() => undefined} />
}
