import { useMemo } from 'react'
import * as THREE from 'three'
import { BUILDINGS, SKY_BRIDGES } from '../../city/buildings'
import { dayLive } from '../../store/useDayNight'
import { useFrame } from '../cityFrame'
import { useMats } from '../materials'
import { canvasTexture } from '../signage'
import { mat4, useDisposeOnUnmount } from '../utils'
import { Instances } from '../world/Instances'

const TONE = { cyan: '#3ee6d2', saffron: '#ffb547', violet: '#b48cff' }
const PLAIN = ['#3ee6d2', '#4fa8ff', '#b48cff', '#ffb547']

/** Light running up the corners of the towers, bands of moving words round the round ones, and glass bridges over the streets. */
export default function LightLines() {
  const { city } = useMats()
  const own = useMemo(() => {
    const uniforms = { uTime: { value: 0 }, uGlow: { value: 0 } }
    const runner = new THREE.MeshBasicMaterial({ color: '#fff' })
    runner.customProgramCacheKey = () => 'runner'
    runner.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRun;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvRun = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRun;\nuniform float uTime;\nuniform float uGlow;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float pulse = pow(fract(vRun.y / 46.0 - uTime * 0.3 + (vRun.x * 0.013 + vRun.z * 0.017) * 4.0), 6.0);
          diffuseColor.rgb *= 0.45 + uGlow * (0.45 + 4.2 * pulse);`,
        )
    }
    const words = canvasTexture(2048, 96, (ctx, w, h) => {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, w, 5)
      ctx.fillRect(0, h - 5, w, 5)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.font = '700 58px Sora, system-ui, sans-serif'
      ctx.fillText('AURA', w * 0.1, h / 2 + 3)
      ctx.fillText('One City. Endless Experiences.', w * 0.5, h / 2 + 3)
      ctx.fillText('AURA', w * 0.9, h / 2 + 3)
    })
    words.wrapS = THREE.RepeatWrapping
    return {
      uniforms,
      runner,
      words,
      band: new THREE.MeshBasicMaterial({ map: words, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      tube: new THREE.CylinderGeometry(0.5, 0.5, 1, 48, 1, true),
      box: new THREE.BoxGeometry(1, 1, 1),
      // Half a tube laid on its side along z.
      vault: new THREE.CylinderGeometry(1.9, 1.9, 1, 16, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2),
      hoop: new THREE.TorusGeometry(1.95, 0.09, 6, 18, Math.PI),
      glass: new THREE.MeshStandardMaterial({ color: '#9fd4ec', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }),
    }
  }, [])
  useDisposeOnUnmount({ a: own.runner, b: own.words, c: own.band, d: own.tube, e: own.box, f: own.vault, g: own.hoop, h: own.glass })

  const data = useMemo(() => {
    const lines: THREE.Matrix4[] = []
    const tones: string[] = []
    const bands: THREE.Matrix4[] = []
    const bandTones: string[] = []
    BUILDINGS.forEach((b, i) => {
      if (b.h < (b.far ? 48 : 26) || b.style === 'stone' || b.style === 'brick') return
      const base = mat4([b.x, 0, b.z], b.rotY)
      const tone = b.crown ? TONE[b.crown] : PLAIN[i % PLAIN.length]
      const put = (x: number, z: number, y0: number, y1: number) => {
        const wide = b.far ? 0.26 : 0.16
        lines.push(base.clone().multiply(mat4([x, (y0 + y1) / 2, z], 0, [wide, y1 - y0, wide])))
        tones.push(tone)
      }
      if (b.style === 'round') {
        const r = (Math.min(b.w, b.d) - 0.4) / 2 + 0.06
        for (let k = 0; k < 4; k++) put(Math.sin((k * Math.PI) / 2 + 0.6) * r, Math.cos((k * Math.PI) / 2 + 0.6) * r, 6, b.h)
        if (!b.far) {
          bands.push(mat4([b.x, b.h * 0.72, b.z], 0, [r * 2 + 2.4, 2.1, r * 2 + 2.4]))
          bandTones.push(tone)
        }
        return
      }
      // Homes rise straight up; the rest draw in part of the way, at heights Buildings chooses.
      const stepped = b.style !== 'homes'
      // The front corners of crowned towers already carry neon.
      const fronts = b.crown && !b.far ? [-1] : [1, -1]
      for (const sx of [1, -1]) for (const sz of fronts) put(sx * (b.w / 2 + 0.03), sz * (b.d / 2 + 0.03), b.far ? 8 : 5, stepped ? b.h * 0.63 : b.h)
      if (stepped) for (const sx of [1, -1]) for (const sz of [1, -1]) put(sx * (b.w * 0.38 + 0.03), sz * (b.d * 0.38 + 0.03), b.h * 0.77, b.h > 52 ? b.h * 0.865 : b.h)
    })
    /** One part of every bridge. Lengths are shares of the bridge's own. */
    const bridge = (p: [number, number], s: [number, number, number]) => SKY_BRIDGES.map((b) => mat4([b.x + p[0], b.y + p[1], b.z], 0, [s[0], s[1], s[2] * b.length]))
    return {
      lines,
      tones,
      bands,
      bandTones,
      floors: bridge([0, 0], [4, 0.45, 1]),
      vaults: bridge([0, 0.22], [1, 1, 1]),
      rails: [-1.95, 1.95].flatMap((x) => bridge([x, 0.28], [0.12, 0.12, 1])),
      hoops: SKY_BRIDGES.flatMap((b) => [-0.5, -0.25, 0, 0.25, 0.5].map((t) => mat4([b.x, b.y + 0.22, b.z + t * (b.length - 0.4)]))),
    }
  }, [])

  useFrame(({ clock }) => {
    own.uniforms.uTime.value = clock.elapsedTime
    own.uniforms.uGlow.value = dayLive.glow
    own.words.offset.x = (clock.elapsedTime * 0.022) % 1
    own.band.color.setScalar(0.35 + dayLive.glow * 1.1)
  })
  return (
    <group>
      <Instances geometry={own.box} material={own.runner} matrices={data.lines} colors={data.tones} shadows={false} />
      <Instances geometry={own.tube} material={own.band} matrices={data.bands} colors={data.bandTones} shadows={false} />
      <Instances geometry={own.box} material={city.white} matrices={data.floors} />
      <Instances geometry={own.vault} material={own.glass} matrices={data.vaults} shadows={false} />
      <Instances geometry={own.hoop} material={city.white} matrices={data.hoops} shadows={false} />
      <Instances geometry={own.box} material={city.neonCyan} matrices={data.rails} shadows={false} />
    </group>
  )
}
