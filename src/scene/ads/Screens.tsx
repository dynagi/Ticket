import { useMemo, useRef } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { SCREENS, type Screen } from '../../city/buildings'
import { AD_TIMING, adAt, ADS } from '../../data/ads'
import { START } from '../../navigation/graph'
import { selectCategory, walkTo } from '../../store/useAuraStore'
import { dayLive } from '../../store/useDayNight'
import { cityLive, useFrame } from '../cityFrame'
import { useMats } from '../materials'
import { mat4, useDisposeOnUnmount } from '../utils'
import { Instances } from '../world/Instances'
import { makeAdSheets, SHEET } from './adArt'

/** One clock for every screen, so a click knows which advert was showing. */
const clock = { time: 0 }

/** Plays the playlist: adverts drift slowly, and change with a wipe, a blind or a ripple of pixels. */
function makeScreenMaterial(map: THREE.Texture, uniforms: { uTime: { value: number }; uPower: { value: number } }, pixels: [number, number]) {
  const material = new THREE.MeshBasicMaterial({ map })
  const n = (v: number) => v.toFixed(2)
  material.customProgramCacheKey = () => `screen-${pixels.join('-')}`
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell;\nvarying vec2 vAt;\nvarying float vStart;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvAt = uv;\nvStart = aCell.x;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vAt;
        varying float vStart;
        uniform float uTime;
        uniform float uPower;`,
      )
      .replace(
        '#include <map_pars_fragment>',
        `#include <map_pars_fragment>
        vec3 advert(float i, vec2 at, float seen) {
          i = mod(i, ${n(ADS.length)});
          vec2 cell = vec2(mod(i, ${n(SHEET.cols)}), ${n(SHEET.rows - 1)} - floor(i / ${n(SHEET.cols)}));
          // A slow push in while it is up.
          at = (at - 0.5) * (1.0 - 0.035 * seen) + 0.5;
          return texture2D(map, (cell + clamp(at, 0.004, 0.996)) / vec2(${n(SHEET.cols)}, ${n(SHEET.rows)})).rgb;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `{
          float clock = uTime / ${n(AD_TIMING.hold)} + vStart * 0.37 + vStart * 5.0;
          float i = floor(clock);
          float seen = clock - i;
          float k = clamp(seen * ${n(AD_TIMING.hold / AD_TIMING.change)}, 0.0, 1.0);
          float style = mod(i + vStart, 3.0);
          float at = style < 1.0 ? vAt.x : style < 2.0 ? fract(vAt.y * 8.0) : fract(sin(dot(floor(vAt * vec2(${n(pixels[0] / 12)}, ${n(pixels[1] / 12)})), vec2(12.99, 78.23))) * 43758.5);
          float on = step(at, k * 1.001);
          vec3 c = mix(advert(i - 1.0, vAt, 1.0), advert(i, vAt, seen), on);
          // A bright edge runs with the wipe.
          if (style < 1.0 && k < 1.0) c += vec3(0.6, 0.8, 1.0) * smoothstep(0.03, 0.0, abs(vAt.x - k));
          // Seen up close, the picture is made of little lamps.
          vec2 grid = vAt * vec2(${n(pixels[0])}, ${n(pixels[1])});
          vec2 lamp = fract(grid) - 0.5;
          float near = clamp(1.0 - max(fwidth(grid.x), fwidth(grid.y)) * 2.2, 0.0, 1.0);
          c *= mix(1.0, 1.28 * smoothstep(0.62, 0.2, length(lamp)), near * 0.55);
          diffuseColor.rgb *= c * uPower;
        }`,
      )
  }
  return material
}

const FRAME = 0.32

/** Every advertising screen in the city: on towers, on roofs and along the pavements. */
export default function Screens({ sharp }: { sharp: boolean }) {
  const { city } = useMats()
  const own = useMemo(() => {
    const sheets = makeAdSheets(sharp)
    const uniforms = { uTime: { value: 0 }, uPower: { value: 1 } }
    return {
      sheets,
      uniforms,
      wide: makeScreenMaterial(sheets.wide, uniforms, [256, 128]),
      tall: makeScreenMaterial(sheets.tall, uniforms, [128, 256]),
      glow: new THREE.MeshBasicMaterial({ map: city.lightPool.map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      plane: new THREE.PlaneGeometry(1, 1),
      box: new THREE.BoxGeometry(1, 1, 1),
      pool: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    }
  }, [sharp, city])
  const { uniforms, ...disposable } = own
  useDisposeOnUnmount(disposable)

  const data = useMemo(() => {
    // Pavement kiosks show a picture on both sides.
    const faces: { s: Screen; back: boolean }[] = SCREENS.flatMap((s) => (s.stand ? [{ s, back: false }, { s, back: true }] : [{ s, back: false }]))
    const at = (s: Screen, p: [number, number, number], size: [number, number, number] = [1, 1, 1], turn = 0) =>
      mat4(s.position, s.rotY).multiply(mat4(p, turn, size))
    const of = (kind: Screen['kind']) => {
      const list = faces.filter((f) => f.s.kind === kind)
      return {
        starts: list.map((f) => f.s.start + (f.back ? 3 : 0)),
        m: list.map(({ s, back }) => at(s, [0, 0, (s.stand ? 0.14 : 0.06) * (back ? -1 : 1)], [s.w, s.h, 1], back ? Math.PI : 0)),
        cells: list.map((f): [number, number] => [f.s.start + (f.back ? 3 : 0), 0]),
      }
    }
    const frames: THREE.Matrix4[] = []
    const posts: THREE.Matrix4[] = []
    const pools: THREE.Matrix4[] = []
    const trims: THREE.Matrix4[] = []
    for (const s of SCREENS) {
      const rim = s.stand === 'kiosk' ? 0.16 : FRAME
      frames.push(at(s, [0, 0, s.stand ? 0 : -0.1], [s.w + rim * 2, s.h + rim * 2, s.stand ? 0.22 : 0.28]))
      if (s.stand === 'roof') {
        for (const x of [-0.38, -0.13, 0.13, 0.38]) posts.push(at(s, [x * s.w, -s.h / 2 - 1.2, -0.1], [0.18, 2.6, 0.18]))
        posts.push(at(s, [0, -s.h / 2 - 0.5, -0.1], [s.w, 0.14, 0.14]))
      }
      if (s.stand === 'kiosk') posts.push(at(s, [0, -s.h / 2 - 0.25, 0], [s.w * 0.7, 0.5, 0.3]))
      else {
        // A strip of light along the bottom edge, and its colour spilling onto the street.
        trims.push(at(s, [0, -s.h / 2 - rim, 0.05], [s.w + rim * 2, 0.09, 0.12]))
        if (!s.stand && s.position[1] < 26) {
          const reach = 7 + s.w * 0.55
          pools.push(mat4([s.position[0] + Math.sin(s.rotY) * reach * 0.42, 0.06, s.position[2] + Math.cos(s.rotY) * reach * 0.42], s.rotY, [s.w * 1.7 + 4, 1, reach * 1.5]))
        }
      }
    }
    const lit = SCREENS.filter((s) => !s.stand && s.position[1] < 26)
    return { wide: of('wide'), tall: of('tall'), frames, posts, pools, trims, lit }
  }, [])

  const pools = useRef<THREE.InstancedMesh>(null)
  const last = useRef(-1)
  const tint = useMemo(() => new THREE.Color(), [])
  useFrame(({ clock: c }) => {
    clock.time = c.elapsedTime
    uniforms.uTime.value = c.elapsedTime
    uniforms.uPower.value = 0.92 + dayLive.glow * 0.5
    own.glow.color.setScalar(dayLive.glow * 0.34)
    // The light on the ground takes the colour of the advert above it.
    const mesh = pools.current
    const beat = Math.floor(c.elapsedTime * 4)
    if (mesh && beat !== last.current) {
      last.current = beat
      data.lit.forEach((s, i) => mesh.setColorAt(i, tint.set(adAt(s.start, c.elapsedTime).colors[0]).lerp(WHITE, 0.25)))
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  })

  const handlers = (starts: number[]) => ({
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (cityLive.paused || e.delta > 6 || e.instanceId === undefined) return
      e.stopPropagation()
      const { category } = adAt(starts[e.instanceId], clock.time)
      if (category) selectCategory(category)
      else walkTo(START)
    },
    onPointerOver: () => {
      if (!cityLive.paused) document.body.style.cursor = 'pointer'
    },
    onPointerOut: () => {
      document.body.style.cursor = ''
    },
  })

  return (
    <group>
      <group {...handlers(data.wide.starts)}>
        <Instances geometry={own.plane} material={own.wide} matrices={data.wide.m} cells={data.wide.cells} shadows={false} />
      </group>
      <group {...handlers(data.tall.starts)}>
        <Instances geometry={own.plane} material={own.tall} matrices={data.tall.m} cells={data.tall.cells} shadows={false} />
      </group>
      <Instances geometry={own.box} material={city.black} matrices={data.frames} />
      <Instances geometry={own.box} material={city.steel} matrices={data.posts} shadows={false} />
      <Instances geometry={own.box} material={city.neonCyan} matrices={data.trims} shadows={false} />
      <instancedMesh
        ref={(mesh) => {
          pools.current = mesh
          if (mesh && !mesh.userData.filled) {
            mesh.userData.filled = true
            data.pools.forEach((m, i) => mesh.setMatrixAt(i, m))
            mesh.computeBoundingSphere()
          }
        }}
        args={[own.pool, own.glow, data.pools.length]}
        raycast={() => undefined}
      />
    </group>
  )
}
const WHITE = new THREE.Color('#ffffff')
