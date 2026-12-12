import { useMemo } from 'react'
import { useFrame } from './cityFrame'
import * as THREE from 'three'
import { useMats } from './materials'
import { mat4, seededRandom, useDisposeOnUnmount } from './utils'
import { Instances } from './world/Instances'
import { BENCHES, FLAGS, STALLS, TREES } from '../city/buildings'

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

function Benches() {
  const m = useMats()
  const own = useMemo(() => ({ box: new THREE.BoxGeometry(1, 1, 1) }), [])
  useDisposeOnUnmount(own)
  const data = useMemo(() => {
    const part = (p: [number, number, number], s: [number, number, number]) => BENCHES.map((b) => mat4(b.position, b.rotationY).multiply(mat4(p, 0, s)))
    return {
      wood: [...part([0, 0.46, 0], [1.9, 0.07, 0.5]), ...part([0, 0.8, -0.24], [1.9, 0.34, 0.06])],
      legs: [...part([-0.75, 0.22, 0], [0.08, 0.44, 0.46]), ...part([0.75, 0.22, 0], [0.08, 0.44, 0.46])],
    }
  }, [])
  return (
    <group>
      <Instances geometry={own.box} material={m.wood} matrices={data.wood} />
      <Instances geometry={own.box} material={m.iron} matrices={data.legs} shadows={false} />
    </group>
  )
}

export default function Decorations() {
  return (
    <group>
      <Flags />
      <Stalls />
      <Benches />
      <Trees />
    </group>
  )
}
