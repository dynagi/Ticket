import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DeviceTier } from '../hooks/useDeviceTier'
import { useMats } from './materials'
import { fillInstances, mat4, seededRandom, useDisposeOnUnmount } from './utils'
import { Instances } from './world/Instances'
import { BUNTING, FLAGS, LANTERN_POLES, LANTERNS, STALLS, TREES } from './world/layout'

// ---------------------------------------------------------------- Lanterns

const LIGHTS = 6

function Lanterns({ pointLights }: { pointLights: boolean }) {
  const m = useMats()
  const glowRef = useRef<THREE.InstancedMesh>(null)
  const lightRefs = useRef<(THREE.PointLight | null)[]>([])

  const data = useMemo(() => {
    // Each pole's arm reaches towards the fountain and the lantern hangs from its end.
    const towardsCentre = (p: readonly number[]) => {
      const len = Math.hypot(p[0], p[2])
      return [-p[0] / len, -p[2] / len]
    }
    const poles = LANTERN_POLES.map((p) => mat4([p[0], 1.7, p[2]]))
    const arms = LANTERN_POLES.map((p) => {
      const [dx, dz] = towardsCentre(p)
      return mat4([p[0] + dx * 0.25, 3.35, p[2] + dz * 0.25], Math.atan2(-dz, dx))
    })
    const lanternPos = [
      ...LANTERN_POLES.map((p) => {
        const [dx, dz] = towardsCentre(p)
        return [p[0] + dx * 0.48, 2.95, p[2] + dz * 0.48] as [number, number, number]
      }),
      ...LANTERNS,
    ]
    const glows = lanternPos.map((p) => mat4(p))
    const caps = lanternPos.map((p) => mat4([p[0], p[1] + 0.3, p[2]]))
    const chains = LANTERNS.map((p) => mat4([p[0], p[1] + 0.75, p[2]]))
    return { poles, arms, glows, caps, chains, lanternPos, count: lanternPos.length }
  }, [])

  const own = useMemo(
    () => ({
      poleGeo: new THREE.CylinderGeometry(0.06, 0.09, 3.4, 8),
      armGeo: new THREE.BoxGeometry(0.5, 0.06, 0.06),
      chainGeo: new THREE.CylinderGeometry(0.015, 0.015, 0.8, 4),
      glowGeo: new THREE.CylinderGeometry(0.16, 0.2, 0.42, 6),
      capGeo: new THREE.ConeGeometry(0.24, 0.22, 6),
      glow: new THREE.MeshBasicMaterial({ toneMapped: false }),
    }),
    [],
  )
  useDisposeOnUnmount(own)

  const base = useMemo(() => data.glows.map(() => '#ffffff'), [data])
  const color = useMemo(() => new THREE.Color(), [])
  const nearest = useRef({ at: -1, ids: [] as number[] })

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    const mesh = glowRef.current
    if (mesh) {
      for (let i = 0; i < data.count; i++) {
        const f = 0.86 + 0.1 * Math.sin(t * 7.3 + i * 1.7) + 0.05 * Math.sin(t * 13.1 + i)
        color.setRGB(2.6 * f, 1.35 * f, 0.45 * f)
        mesh.setColorAt(i, color)
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    if (!pointLights) return
    // Only a handful of real lights: move them to the lanterns nearest the camera a few times a second.
    if (t - nearest.current.at > 0.4) {
      const cx = camera.position.x
      const cz = camera.position.z
      nearest.current.at = t
      nearest.current.ids = data.lanternPos
        .map((p, i) => [Math.hypot(p[0] - cx, p[2] - cz), i] as const)
        .sort((a, b) => a[0] - b[0])
        .slice(0, LIGHTS)
        .map(([, i]) => i)
    }
    lightRefs.current.forEach((l, k) => {
      const i = nearest.current.ids[k]
      if (!l || i === undefined) return
      const p = data.lanternPos[i]
      l.position.set(p[0], p[1] - 0.1, p[2])
      l.intensity = 18 * (0.88 + 0.12 * Math.sin(t * 6.1 + i * 2.3))
    })
  })

  useLayoutEffect(() => {
    if (glowRef.current) fillInstances(glowRef.current, data.glows, base)
  }, [data, base])

  return (
    <group>
      <Instances geometry={own.poleGeo} material={m.iron} matrices={data.poles} />
      <Instances geometry={own.armGeo} material={m.iron} matrices={data.arms} shadows={false} />
      <Instances geometry={own.chainGeo} material={m.iron} matrices={data.chains} shadows={false} />
      <Instances geometry={own.capGeo} material={m.gold} matrices={data.caps} shadows={false} />
      <instancedMesh ref={glowRef} args={[own.glowGeo, own.glow, data.count]} />
      {pointLights &&
        Array.from({ length: LIGHTS }, (_, i) => (
          <pointLight
            key={i}
            ref={(l) => {
              lightRefs.current[i] = l
            }}
            color="#ffa850"
            intensity={18}
            distance={13}
            decay={2}
          />
        ))}
    </group>
  )
}

// ---------------------------------------------------------------- Flags

/** Standard material with a vertex wave added, so flags ripple and still take scene lighting. */
function makeWaveMaterial(time: { value: number }, amplitude: number) {
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85 })
  // The amplitude is baked into the shader source, so each amplitude needs its own program.
  material.customProgramCacheKey = () => `wave-${amplitude}`
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float ph = 0.0;
        #ifdef USE_INSTANCING
          ph = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.5;
        #endif
        float k = position.x * ${amplitude.toFixed(3)};
        transformed.z += sin(position.x * 3.6 - uTime * 4.2 + ph) * k;
        transformed.y += sin(position.x * 2.4 - uTime * 3.1 + ph) * k * 0.3;`,
      )
  }
  return material
}

function Flags() {
  const m = useMats()
  const own = useMemo(() => {
    const time = { value: 0 }
    return {
      time,
      cloth: makeWaveMaterial(time, 0.16),
      clothGeo: new THREE.PlaneGeometry(1.3, 0.8, 16, 4).translate(0.65, -0.4, 0),
      poleGeo: new THREE.CylinderGeometry(0.035, 0.045, 1, 6),
    }
  }, [])
  useDisposeOnUnmount({ a: own.cloth, b: own.clothGeo, c: own.poleGeo })
  useFrame((_, dt) => {
    own.time.value += dt
  })

  const data = useMemo(() => {
    const withPoles = FLAGS.filter((f) => f.pole > 0)
    return {
      flags: FLAGS.map((f) => mat4(f.top, 0, f.scale)),
      colors: FLAGS.map((f) => f.color),
      poles: withPoles.map((f) => mat4([f.top[0], f.top[1] - f.pole / 2, f.top[2]], 0, [f.scale, f.pole, f.scale])),
    }
  }, [])

  return (
    <group>
      <Instances geometry={own.clothGeo} material={own.cloth} matrices={data.flags} colors={data.colors} shadows={false} />
      <Instances geometry={own.poleGeo} material={m.gold} matrices={data.poles} shadows={false} />
    </group>
  )
}

// ---------------------------------------------------------------- Bunting

const PENNANT_COLORS = ['#f2a922', '#c0262d', '#ee7b22', '#f6e7c8', '#2e8b57', '#c2185b']

function Bunting() {
  const own = useMemo(() => {
    const tri = new THREE.BufferGeometry()
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.17, 0, 0, 0.17, 0, 0, 0, -0.38, 0], 3))
    tri.computeVertexNormals()
    const time = { value: 0 }
    return {
      time,
      tri,
      cloth: makeWaveMaterial(time, 0.0),
      line: new THREE.LineBasicMaterial({ color: '#4a2c18' }),
    }
  }, [])
  useDisposeOnUnmount({ a: own.tri, b: own.cloth, c: own.line })

  const data = useMemo(() => {
    const matrices: THREE.Matrix4[] = []
    const colors: string[] = []
    const linePoints: number[] = []
    const pointAt = (a: readonly number[], b: readonly number[], t: number, sag: number) =>
      [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t] as [number, number, number]

    BUNTING.forEach(([a, b], s) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      const sag = len * 0.07
      const rotY = Math.atan2(-(b[2] - a[2]), b[0] - a[0])
      const steps = 24
      for (let i = 0; i < steps; i++) {
        linePoints.push(...pointAt(a, b, i / steps, sag), ...pointAt(a, b, (i + 1) / steps, sag))
      }
      const count = Math.floor(len / 0.55)
      for (let i = 1; i < count; i++) {
        matrices.push(mat4(pointAt(a, b, i / count, sag), rotY))
        colors.push(PENNANT_COLORS[(i + s) % PENNANT_COLORS.length])
      }
    })
    const lineGeo = new THREE.BufferGeometry()
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePoints, 3))
    return { matrices, colors, lineGeo }
  }, [])
  useDisposeOnUnmount({ a: data.lineGeo })

  return (
    <group>
      <lineSegments geometry={data.lineGeo} material={own.line} />
      <Instances geometry={own.tri} material={own.cloth} matrices={data.matrices} colors={data.colors} shadows={false} />
    </group>
  )
}

// ---------------------------------------------------------------- Market stalls

const CANOPY_COLORS = ['#c0262d', '#ee7b22', '#1f7a7a', '#f2a922', '#7b2d8b', '#2e5aa8']
const GOODS_COLORS = ['#e3a21a', '#b22222', '#6b8e23', '#f28c28', '#6a1b9a', '#f4d03f', '#8b4513']

function Stalls() {
  const m = useMats()
  const own = useMemo(
    () => ({
      table: new THREE.BoxGeometry(1.8, 0.8, 0.9),
      post: new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6),
      canopyGeo: new THREE.ConeGeometry(1.35, 0.75, 4, 1),
      goodsGeo: new THREE.SphereGeometry(1, 10, 6),
      canopy: new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }),
      goods: new THREE.MeshStandardMaterial({ roughness: 0.8 }),
    }),
    [],
  )
  useDisposeOnUnmount(own)

  const data = useMemo(() => {
    const rand = seededRandom(11)
    const tables: THREE.Matrix4[] = []
    const posts: THREE.Matrix4[] = []
    const canopies: THREE.Matrix4[] = []
    const canopyColors: string[] = []
    const goods: THREE.Matrix4[] = []
    const goodsColors: string[] = []
    STALLS.forEach((s, i) => {
      const base = mat4(s.position, s.rotationY)
      const at = (local: THREE.Matrix4) => base.clone().multiply(local)
      tables.push(at(mat4([0, 0.4, 0])))
      for (const [x, z] of [[-0.85, -0.42], [0.85, -0.42], [-0.85, 0.42], [0.85, 0.42]]) posts.push(at(mat4([x, 1.1, z])))
      canopies.push(at(mat4([0, 2.55, 0], Math.PI / 4, [1, 1, 1]).premultiply(new THREE.Matrix4().makeScale(1, 1, 0.62))))
      canopyColors.push(CANOPY_COLORS[i % CANOPY_COLORS.length])
      for (const x of [-0.55, 0, 0.55]) {
        goods.push(at(mat4([x, 0.88, 0.05], 0, [0.3, 0.16 + rand() * 0.06, 0.26])))
        goodsColors.push(GOODS_COLORS[Math.floor(rand() * GOODS_COLORS.length)])
      }
    })
    return { tables, posts, canopies, canopyColors, goods, goodsColors }
  }, [])

  return (
    <group>
      <Instances geometry={own.table} material={m.wood} matrices={data.tables} />
      <Instances geometry={own.post} material={m.wood} matrices={data.posts} />
      <Instances geometry={own.canopyGeo} material={own.canopy} matrices={data.canopies} colors={data.canopyColors} />
      <Instances geometry={own.goodsGeo} material={own.goods} matrices={data.goods} colors={data.goodsColors} />
    </group>
  )
}

// ---------------------------------------------------------------- Trees

function Trees() {
  const own = useMemo(
    () => ({
      trunkGeo: new THREE.CylinderGeometry(0.16, 0.26, 3, 7),
      leafGeo: new THREE.IcosahedronGeometry(1.5, 1),
      trunk: new THREE.MeshStandardMaterial({ color: '#5b3a24', roughness: 1 }),
      leaves: new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }),
    }),
    [],
  )
  useDisposeOnUnmount(own)

  const data = useMemo(() => {
    const rand = seededRandom(3)
    const greens = ['#4f6b2a', '#5c7a2e', '#3f5d24', '#6b8434']
    const trunks: THREE.Matrix4[] = []
    const leaves: THREE.Matrix4[] = []
    const leafColors: string[] = []
    TREES.forEach(({ position: [x, , z], scale: s }) => {
      trunks.push(mat4([x, 1.5 * s, z], 0, s))
      leaves.push(mat4([x, 3.6 * s, z], rand() * 3, s))
      leaves.push(mat4([x + 0.7 * s, 4.4 * s, z + 0.3 * s], rand() * 3, s * 0.7))
      leafColors.push(greens[Math.floor(rand() * greens.length)], greens[Math.floor(rand() * greens.length)])
    })
    return { trunks, leaves, leafColors }
  }, [])

  return (
    <group>
      <Instances geometry={own.trunkGeo} material={own.trunk} matrices={data.trunks} />
      <Instances geometry={own.leafGeo} material={own.leaves} matrices={data.leaves} colors={data.leafColors} />
    </group>
  )
}

export default function Decorations({ tier }: { tier: DeviceTier }) {
  return (
    <group>
      <Lanterns pointLights={tier !== 'mobile'} />
      <Flags />
      <Bunting />
      <Stalls />
      <Trees />
    </group>
  )
}
