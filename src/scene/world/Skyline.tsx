import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { dayLive } from '../../store/useDayNight'
import { skyLive } from '../skyColors'
import { seededRandom, useDisposeOnUnmount } from '../utils'

const R = 470
const H = 92

/** Far-off city on the horizon: one ring with a drawn silhouette, hazy by day and dotted with light at night. */
export default function Skyline() {
  const own = useMemo(() => {
    const rand = seededRandom(404)
    const el = document.createElement('canvas')
    el.width = 4096
    el.height = 256
    const ctx = el.getContext('2d')!
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, el.width, el.height)
    // Red = building, red + green = lit window.
    let x = 0
    while (x < el.width) {
      const w = 14 + rand() * 34
      const turn = (x / el.width) * Math.PI * 2
      const cluster = 0.55 + 0.45 * Math.sin(turn * 5) * Math.sin(turn * 2 + 1)
      const h = 46 + rand() * 60 + rand() * 120 * cluster
      ctx.fillStyle = '#f00'
      ctx.fillRect(x, 256 - h, Math.min(w, el.width - x), h)
      if (rand() < 0.16) {
        // A dome here and there keeps the silhouette Indian.
        ctx.beginPath()
        ctx.ellipse(x + w / 2, 256 - h, w * 0.4, w * 0.5, 0, Math.PI, 0)
        ctx.fill()
      }
      ctx.fillStyle = '#ff0'
      for (let y = 256 - h + 6; y < 250; y += 7) {
        for (let wx = x + 3; wx < x + w - 4; wx += 6) if (rand() < 0.32) ctx.fillRect(wx, y, 2.4, 2.6)
      }
      x += w + (rand() < 0.2 ? rand() * 10 : 0)
    }
    const map = new THREE.CanvasTexture(el)
    map.wrapS = THREE.RepeatWrapping
    return {
      map,
      geometry: new THREE.CylinderGeometry(R, R, H, 64, 1, true).translate(0, H / 2 - 4, 0),
      material: new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: map },
          uHaze: { value: new THREE.Color() },
          uBody: { value: new THREE.Color() },
          uGlow: { value: 0 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform sampler2D uMap;
          uniform vec3 uHaze;
          uniform vec3 uBody;
          uniform float uGlow;
          varying vec2 vUv;
          void main() {
            vec4 t = texture2D(uMap, vUv);
            if (t.r < 0.5) discard;
            vec3 c = mix(uHaze, uBody, smoothstep(0.02, 0.75, vUv.y) * 0.85);
            c += vec3(1.0, 0.72, 0.4) * t.g * uGlow * 0.9;
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        side: THREE.BackSide,
      }),
    }
  }, [])
  useDisposeOnUnmount(own)

  useFrame(() => {
    const u = own.material.uniforms
    u.uHaze.value.copy(skyLive.horizon)
    u.uBody.value.copy(skyLive.silhouette)
    u.uGlow.value = dayLive.glow
  })

  return <mesh geometry={own.geometry} material={own.material} />
}
