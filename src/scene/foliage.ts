import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../city/random'

const SIZE = 256

/** A spray of leaves on clear ground. The bottom-left corner is solid white, for bark and the dark inside of the tree. */
function leafTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')!
  const rand = seededRandom(27)
  for (let k = 0; k < 150; k++) {
    const a = rand() * Math.PI * 2
    const r = Math.sqrt(rand()) * SIZE * 0.4
    const shade = 130 + (k / 150) * 125
    ctx.save()
    ctx.translate(SIZE / 2 + Math.cos(a) * r, SIZE / 2 + Math.sin(a) * r)
    ctx.rotate(a + (rand() - 0.5) * 1.6)
    ctx.fillStyle = `rgb(${shade},${shade},${shade * 0.94})`
    ctx.beginPath()
    ctx.ellipse(0, 0, 17 + rand() * 7, 6 + rand() * 3, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, SIZE - 14, 14, 14)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

type V3 = [number, number, number]
const LIMBS: { at: V3; r: number }[] = [
  { at: [0, 4.15, 0], r: 1.25 },
  { at: [0.95, 3.75, 0.3], r: 0.95 },
  { at: [-0.85, 3.7, 0.45], r: 1.0 },
  { at: [0.1, 3.65, -1.0], r: 0.95 },
  { at: [-0.4, 4.85, -0.3], r: 0.85 },
  { at: [0.5, 4.75, 0.4], r: 0.8 },
]
const CENTRE = new THREE.Vector3(0, 3.7, 0)

/** One broad street tree: bark, branches, and leaves as small cards lit as if the crown were round. */
export function makeTree() {
  const rand = seededRandom(64)
  const solid = (g: THREE.BufferGeometry, tint: (y: number) => THREE.Color) => {
    const out = g.index ? g.toNonIndexed() : g
    const p = out.attributes.position
    const color = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) tint(p.getY(i)).toArray(color, i * 3)
    out.setAttribute('color', new THREE.BufferAttribute(color, 3))
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2).fill(0.02), 2))
    return out
  }
  const bark = new THREE.Color('#5d4632')
  const limb = (a: V3, b: V3, r0: number, r1: number) => {
    const from = new THREE.Vector3(...a)
    const to = new THREE.Vector3(...b)
    const g = new THREE.CylinderGeometry(r1, r0, from.distanceTo(to), 7, 1, true)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()))
    return solid(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), () => bark)
  }
  const parts = [
    limb([0, 0, 0], [0.06, 0.35, 0.02], 0.3, 0.19),
    limb([0.06, 0.3, 0.02], [-0.04, 2.5, 0.04], 0.19, 0.14),
    ...LIMBS.slice(0, 4).map((l) => limb([-0.04, 2.35, 0.04], [l.at[0] * 0.9, l.at[1] - 0.2, l.at[2] * 0.9], 0.11, 0.045)),
  ]
  const low = new THREE.Color('#1f3316')
  const high = new THREE.Color('#7da546')
  const shade = (y: number, k = 1) => low.clone().lerp(high, THREE.MathUtils.smoothstep(y, 2.6, 5.5) * k)
  for (const { at, r } of LIMBS) parts.push(solid(new THREE.IcosahedronGeometry(r * 0.78, 1).translate(...at), (y) => shade(y, 0.45)))

  // From a distance: a trunk and a few plain clumps.
  const far = mergeGeometries([
    solid(new THREE.CylinderGeometry(0.14, 0.24, 2.8, 5, 1, true).translate(0, 1.4, 0), () => bark),
    ...LIMBS.map(({ at, r }) => solid(new THREE.IcosahedronGeometry(r * 1.12, r > 1.1 ? 1 : 0).translate(...at), (y) => shade(y, 0.85))),
  ])

  const n = new THREE.Vector3()
  const c = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  for (const { at, r } of LIMBS) {
    for (let k = 0; k < 26; k++) {
      // Evenly over the ball.
      const y = 1 - ((k + 0.5) / 26) * 1.85
      const a = k * 2.39996 + at[0] * 5
      const s = Math.sqrt(Math.max(0, 1 - y * y))
      n.set(Math.cos(a) * s, y, Math.sin(a) * s)
      c.set(...at).addScaledVector(n, r * (0.82 + rand() * 0.24))
      const size = r * (0.85 + rand() * 0.4)
      // Facing out, but tipped about so the edge never looks smooth.
      turn.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.clone().add(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(1.3)).normalize())
      const card = new THREE.PlaneGeometry(size, size).rotateZ(rand() * 6.3).applyQuaternion(turn).translate(c.x, c.y, c.z).toNonIndexed()
      const p = card.attributes.position
      const normal = card.attributes.normal
      const color = new Float32Array(p.count * 3)
      const tint = shade(c.y, 0.8 + rand() * 0.4)
      for (let i = 0; i < p.count; i++) {
        tint.toArray(color, i * 3)
        n.fromBufferAttribute(p, i).sub(CENTRE).normalize()
        normal.setXYZ(i, n.x, n.y, n.z)
      }
      card.setAttribute('color', new THREE.BufferAttribute(color, 3))
      parts.push(card)
    }
  }
  const geometry = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  const texture = leafTexture()
  const time = { value: 0 }
  const material = new THREE.MeshStandardMaterial({ map: texture, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85 })
  material.customProgramCacheKey = () => 'tree'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time
    shader.vertexShader = ('uniform float uTime;\n' + shader.vertexShader).replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        // A light breeze, stronger towards the top.
        float breeze = uTime * 1.3 + instanceMatrix[3].x * 0.3 + instanceMatrix[3].z * 0.2;
        transformed.xz += vec2(sin(breeze), cos(breeze * 0.8)) * 0.012 * max(0.0, position.y - 2.0);
        transformed += normal * sin(breeze * 2.7 + position.x * 5.0 + position.z * 4.0) * 0.02 * step(2.7, position.y);
      #endif`,
    )
    // Cards are lit by the round crown's direction on both faces.
    shader.fragmentShader = shader.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
  }
  return { geometry, far, material, texture, time }
}
