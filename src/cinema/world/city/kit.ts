import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// A small kit for building the cities' monuments in code. Every part is added with its own paint,
// how much it glows at night, and when it arrives as the monument assembles itself; all of it is
// merged into one geometry, so a whole monument costs one draw.

export type V3 = [number, number, number]

/** An opening in a wall: its middle, width and height, and how pointed its top is (0 round, 1 pointed). */
export interface Hole {
  x: number
  w: number
  h: number
  y?: number
  point?: number
}

const raw = (hex: string): V3 => {
  const n = parseInt(hex.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

export class Kit {
  private parts: THREE.BufferGeometry[] = []
  private colour: V3 = [1, 1, 1]
  private glow = 0
  private order = 0

  /** Paint for what comes next, and how brightly it glows at night (0 not at all, 1 and up a lamp). */
  paint(hex: string, glow = 0) {
    this.colour = raw(hex)
    this.glow = glow
    return this
  }

  /** When what comes next arrives as the monument assembles: 0 first, 1 last. */
  at(order: number) {
    this.order = THREE.MathUtils.clamp(order, 0, 1)
    return this
  }

  /** Adds any geometry, moved, turned (x, y, z in radians) and scaled. */
  put(geometry: THREE.BufferGeometry, at: V3, turn: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...scale))
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (g !== geometry) geometry.dispose()
    g.applyMatrix4(m)
    g.deleteAttribute('uv')
    const n = g.attributes.position.count
    const colour = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) colour.set(this.colour, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(colour, 3))
    g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n).fill(this.glow), 1))
    g.setAttribute('aPiece', new THREE.BufferAttribute(new Float32Array(n).fill(this.order), 1))
    this.parts.push(g)
    return this
  }

  /** A box standing on y. */
  block(w: number, h: number, d: number, x: number, y: number, z: number, turn = 0) {
    return this.put(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), [x, y, z], [0, turn, 0])
  }

  /** A round or many-sided column standing on y. */
  cyl(top: number, bottom: number, h: number, x: number, y: number, z: number, sides = 12) {
    return this.put(new THREE.CylinderGeometry(top, bottom, h, sides).translate(0, h / 2, 0), [x, y, z])
  }

  /** A point on top of something: a cone standing on y. */
  cone(r: number, h: number, x: number, y: number, z: number, sides = 10) {
    return this.put(new THREE.ConeGeometry(r, h, sides).translate(0, h / 2, 0), [x, y, z])
  }

  /** A half sphere on y, squashed or stretched by `tall`. */
  dome(r: number, x: number, y: number, z: number, sides = 14, tall = 1) {
    return this.put(new THREE.SphereGeometry(r, sides, Math.max(3, sides >> 1), 0, Math.PI * 2, 0, Math.PI / 2), [x, y, z], [0, 0, 0], [1, tall, 1])
  }

  /** An onion dome: swells out, then draws in to a point. `h` is its height. */
  onion(r: number, h: number, x: number, y: number, z: number, sides = 12) {
    const profile = [
      [0.55, 0],
      [0.95, 0.18],
      [1, 0.34],
      [0.86, 0.56],
      [0.5, 0.78],
      [0.16, 0.92],
      [0.001, 1],
    ].map(([a, b]) => new THREE.Vector2(a * r, b * h))
    return this.put(new THREE.LatheGeometry(profile, sides), [x, y, z])
  }

  /** A wall `w` wide, `h` high and `d` deep standing on y, with arched openings through it. */
  arches(w: number, h: number, d: number, holes: Hole[], x: number, y: number, z: number, turn = 0) {
    const shape = new THREE.Shape()
    shape.moveTo(-w / 2, 0)
    shape.lineTo(w / 2, 0)
    shape.lineTo(w / 2, h)
    shape.lineTo(-w / 2, h)
    shape.lineTo(-w / 2, 0)
    for (const o of holes) {
      const r = o.w / 2
      const base = o.y ?? 0
      const spring = base + o.h - r * (1 + 0.3 * (o.point ?? 0))
      const p = new THREE.Path()
      p.moveTo(o.x - r, base)
      p.lineTo(o.x - r, spring)
      if (o.point) {
        p.quadraticCurveTo(o.x - r, spring + r * 0.95, o.x, spring + r * (1 + 0.3 * o.point))
        p.quadraticCurveTo(o.x + r, spring + r * 0.95, o.x + r, spring)
      } else p.absarc(o.x, spring, r, Math.PI, 0, true)
      p.lineTo(o.x + r, base)
      p.lineTo(o.x - r, base)
      shape.holes.push(p)
    }
    const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 10 })
    g.translate(0, 0, -d / 2)
    return this.put(g, [x, y, z], [0, turn, 0])
  }

  /** A straight member from one point to another, `t` thick: for trusses, poles and ropes. */
  beam(a: V3, b: V3, t: number) {
    const from = new THREE.Vector3(...a)
    const to = new THREE.Vector3(...b)
    const long = from.distanceTo(to)
    const g = new THREE.BoxGeometry(t, long, t)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())
    g.applyQuaternion(q)
    const mid = from.add(to).multiplyScalar(0.5)
    return this.put(g, [mid.x, mid.y, mid.z])
  }

  /** Everything added, as one geometry. */
  done() {
    const g = mergeGeometries(this.parts, false)
    this.parts.forEach((p) => p.dispose())
    this.parts = []
    if (!g) throw new Error('Nothing was built')
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  }
}

/** A repeatable random series, so a monument is the same every visit. */
export function series(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}
