import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { CATEGORIES, FLAGSHIP, getCategory, shopPose, type CategoryId } from '../data/categories'
import { auraStore } from '../store/useAuraStore'
import { useFrame } from './cityFrame'
import { mat4, useDisposeOnUnmount } from './utils'

/** Reach of the moving arrows in front of the door, in metres. */
const RUNWAY = 5

/** Lights up the way in: a glowing frame round the shop front and arrows running to its door. Shown for the shop being visited or pointed at. */
export default function EntranceGlow() {
  const group = useRef<THREE.Group>(null)
  const live = useRef<{ id: CategoryId | null; amount: number }>({ id: null, amount: 0 })
  const own = useMemo(() => {
    const uniforms = { uTime: { value: 0 }, uAmount: { value: 0 }, uColor: { value: new THREE.Color() } }
    const base = { uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }' }
    return {
      uniforms,
      floor: new THREE.ShaderMaterial({
        ...base,
        fragmentShader: `uniform float uTime; uniform float uAmount; uniform vec3 uColor; varying vec2 vUv;
        void main(){
          float x = abs(vUv.x - 0.5) * 2.0;
          float v = vUv.y * 4.0 + x * 0.7 - uTime * 1.5;
          float bar = smoothstep(0.0, 0.08, fract(v)) * smoothstep(0.36, 0.24, fract(v));
          float edge = smoothstep(1.0, 0.82, x) * smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.8, vUv.y);
          gl_FragColor = vec4(uColor * 1.7, (bar * 0.75 + 0.1) * edge * uAmount);
        }`,
      }),
      frame: new THREE.ShaderMaterial({
        ...base,
        fragmentShader: `uniform float uTime; uniform float uAmount; uniform vec3 uColor; varying vec2 vUv;
        void main(){ gl_FragColor = vec4(uColor * (1.9 + 0.7 * sin(uTime * 3.2)), uAmount); }`,
      }),
      plane: new THREE.PlaneGeometry(FLAGSHIP.width * 0.5, RUNWAY).rotateX(-Math.PI / 2),
      bar: new THREE.BoxGeometry(1, 1, 1),
    }
  }, [])
  useDisposeOnUnmount({ a: own.floor, b: own.frame, c: own.plane, d: own.bar })
  const poses = useMemo(() => new Map(CATEGORIES.map((c) => [c.id, mat4(shopPose(c).position, shopPose(c).rotationY)])), [])

  useFrame(({ clock }, delta) => {
    const g = group.current
    if (!g) return
    const s = auraStore.get()
    const inside = s.phase === 'focused' || s.phase === 'opening' || s.phase === 'loading'
    const going = s.phase === 'moving' && s.command?.cmd.type === 'enter' ? s.command.cmd.id : null
    const asked = inside ? null : (going ?? (s.nearCinema ? 'movies' : s.nearShop) ?? s.hovered)
    // The cinema's entrance lights itself.
    const want = asked === 'movies' ? null : asked
    const l = live.current
    // Fade out at one shop before lighting the next.
    if (want && (want === l.id || l.amount < 0.02)) {
      if (want !== l.id) {
        l.id = want
        own.uniforms.uColor.value.set(getCategory(want).glow)
        g.matrix.copy(poses.get(want)!)
        g.matrixWorldNeedsUpdate = true
      }
      l.amount = Math.min(1, l.amount + delta * 2.6)
    } else l.amount = Math.max(0, l.amount - delta * 4)
    g.visible = l.amount > 0.01
    own.uniforms.uAmount.value = l.amount
    own.uniforms.uTime.value = clock.elapsedTime
  })

  const { width, roof, front } = FLAGSHIP
  const w = width / 2 + 0.25
  return (
    <group ref={group} visible={false} matrixAutoUpdate={false}>
      <mesh geometry={own.plane} material={own.floor} position={[0, 0.14, front + 0.4 + RUNWAY / 2]} renderOrder={2} raycast={() => undefined} />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={own.bar} material={own.frame} position={[s * w, roof / 2, front + 0.2]} scale={[0.12, roof, 0.12]} raycast={() => undefined} />
      ))}
      <mesh geometry={own.bar} material={own.frame} position={[0, roof, front + 0.2]} scale={[w * 2, 0.12, 0.12]} raycast={() => undefined} />
    </group>
  )
}
