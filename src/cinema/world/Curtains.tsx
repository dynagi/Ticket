import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { colourOf } from '../colour'
import { tone, useOwn } from './parts'

const vertex = /* glsl */ `
  uniform float uSide, uHalf, uTall, uOpen, uTime;
  varying vec2 vUv; varying vec3 vP; varying float vFold;
  void main() {
    vUv = uv;
    // The hem trails behind the rail, the way heavy cloth does.
    float open = smoothstep(0.0, 1.0, uOpen * 1.35 - 0.35 * (1.0 - uv.y));
    float outer = uHalf * 1.12;
    float width = outer * mix(1.01, 0.2 + 0.07 * uv.y * uv.y, open);
    float moving = sin(uOpen * 3.1416);
    float sway = sin(uTime * 0.9 + uv.y * 4.0 + uv.x * 5.0) * (0.02 + 0.1 * moving) * (1.0 - uv.y);
    vFold = uv.x * 56.5 + sin(uv.y * 5.0 + uv.x * 9.0) * 0.35;
    vec3 p = vec3(uSide * (outer - width * uv.x + sway), (uv.y - 0.02) * uTall, sin(vFold) * mix(0.16, 0.3, open));
    vec4 w = modelMatrix * vec4(p, 1.0);
    vP = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`

const fragment = /* glsl */ `
  uniform vec3 uDeep, uBright, uTint, uGold; uniform float uMix, uSpot, uTime, uTall;
  varying vec2 vUv; varying vec3 vP; varying float vFold;
  void main() {
    float crest = 0.5 + 0.5 * sin(vFold);
    vec3 cloth = mix(uBright, uBright * 0.35 + uTint * 0.5, uMix);
    vec3 c = mix(uDeep * 0.4, cloth * 0.62, pow(crest, 1.7));
    // Velvet catches light just beside each crest.
    c += cloth * 0.3 * smoothstep(0.25, 0.0, abs(crest - 0.84));
    c *= 0.42 + 0.58 * smoothstep(uTall * 0.85, 0.0, vP.y);
    // The follow spot wanders over the closed cloth before the show.
    vec2 at = vec2(sin(uTime * 1.5) * 1.6, 3.0 + sin(uTime * 2.1) * 0.4);
    c *= 1.0 + uSpot * 1.7 * smoothstep(2.9, 1.3, length(vP.xy - at));
    // Gold braid, then a fringe.
    float braid = smoothstep(0.03, 0.0, abs(vP.y - 0.62) - 0.05);
    float fringe = step(vP.y, 0.5) * (0.55 + 0.45 * sin(vUv.x * 620.0));
    c = mix(c, uGold * (0.35 + 0.65 * crest), max(braid, fringe));
    gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(2.2)), 1.0);
    #include <colorspace_fragment>
  }`

/** What the world animates. */
export interface Show {
  /** 0 closed, 1 open. */
  open: number
  /** The follow spot on the closed curtain, 0 to 1. */
  spot: number
}

const TALL = 13

/** A pair of velvet stage curtains that always fill the window, dyed a little with the film's own colour. */
export default function Curtains({ show, posterUrl, z, still }: { show: Show; posterUrl?: string; z: number; still: boolean }) {
  const common = useMemo(
    () => ({
      uHalf: { value: 7 }, uTall: { value: TALL }, uOpen: { value: 0 }, uSpot: { value: 0 }, uTime: { value: 0 }, uMix: { value: 0 },
      uDeep: { value: tone('#1a0a48') }, uBright: { value: tone('#7a45ff') }, uTint: { value: tone('#7a45ff') }, uGold: { value: tone('#ffc83d') },
    }),
    [],
  )
  const own = useOwn(() => {
    const make = (side: number) =>
      new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...common, uSide: { value: side } }, vertexShader: vertex, fragmentShader: fragment })
    return { cloth: new THREE.PlaneGeometry(1, 1, 220, 24), left: make(-1), right: make(1) }
  })
  useEffect(() => {
    if (!posterUrl) return
    let on = true
    colourOf(posterUrl, (c) => {
      if (!on || !c) return
      common.uTint.value.fromArray(c)
      common.uMix.value = 0.45
    })
    return () => {
      on = false
    }
  }, [posterUrl, common])
  useFrame(({ clock, camera }) => {
    const lens = camera as THREE.PerspectiveCamera
    common.uHalf.value = Math.tan(THREE.MathUtils.degToRad(lens.fov / 2)) * Math.abs(camera.position.z - z) * lens.aspect
    common.uOpen.value = show.open
    common.uSpot.value = show.spot
    common.uTime.value = still ? 0 : clock.elapsedTime
  })
  return (
    <group position-z={z}>
      <mesh geometry={own.cloth} material={own.left} frustumCulled={false} />
      <mesh geometry={own.cloth} material={own.right} frustumCulled={false} />
    </group>
  )
}
