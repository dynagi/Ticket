import { useMemo } from 'react'
import * as THREE from 'three'
import { clearOfDoors, isOpen, LAMPS, nearLane, SPANS_X, SPANS_Z } from '../../city/buildings'
import { AVENUE_NAMES, AVENUES, CROSS, CROSS_NAMES, districtAt, LANES } from '../../city/plan'
import type { DeviceTier } from '../../hooks/useDeviceTier'
import { useMats } from '../materials'
import { makeParkedScooter } from '../life/vehicles'
import { block, join, painted } from '../paint'
import { canvasTexture } from '../signage'
import { mat4, seededRandom, useDisposeOnUnmount } from '../utils'
import { NearInstances } from './NearInstances'

type V3 = [number, number, number]
class Bag {
  m: THREE.Matrix4[] = []
  c: string[] = []
  add(p: V3, turn = 0, color = '#ffffff', s: number | V3 = 1) {
    this.m.push(mat4(p, turn, s))
    this.c.push(color)
  }
}
const post = (r: number, h: number, at: V3, color: string, sides = 8) => painted(new THREE.CylinderGeometry(r, r, h, sides).translate(...at), color)
const ball = (r: number, at: V3, color: string, squash = 1) => painted(new THREE.SphereGeometry(r, 10, 6).scale(1, squash, 1).translate(...at), color)
/** A bar between two points. */
function bar(a: V3, b: V3, r: number, color: string) {
  const from = new THREE.Vector3(...a)
  const to = new THREE.Vector3(...b)
  const g = new THREE.CylinderGeometry(r, r, from.distanceTo(to), 6)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()))
  return painted(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), color)
}

/** White parts take the colour of each copy. */
function makeShapes() {
  const leaf = (x: number, y: number, z: number, r: number, c: string) => painted(new THREE.IcosahedronGeometry(r, 1).translate(x, y, z), c)
  return {
    bollard: join([post(0.075, 0.82, [0, 0.41, 0], '#2b3038'), post(0.085, 0.08, [0, 0.68, 0], '#ffc24d'), ball(0.085, [0, 0.82, 0], '#2b3038', 0.6)]),
    bin: join([
      post(0.27, 0.78, [0, 0.46, 0], '#2f6b52', 14),
      ...[0.24, 0.66].map((y) => post(0.285, 0.05, [0, y, 0], '#d9dee4', 14)),
      painted(new THREE.SphereGeometry(0.29, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1).translate(0, 0.85, 0), '#245441'),
      block([0.3, 0.12, 0.08], [0, 0.86, 0.22], '#11151a'),
    ]),
    /** India's red letter box. */
    postbox: join([
      post(0.26, 1.15, [0, 0.68, 0], '#c32127', 16),
      post(0.3, 0.12, [0, 0.06, 0], '#1b1d21', 16),
      post(0.3, 0.07, [0, 1.26, 0], '#a3181d', 16),
      painted(new THREE.SphereGeometry(0.27, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1).translate(0, 1.29, 0), '#c32127'),
      block([0.3, 0.05, 0.06], [0, 1.04, 0.24], '#15171b'),
      block([0.26, 0.3, 0.04], [0, 0.72, 0.25], '#f3efe4'),
    ]),
    hydrant: join([
      post(0.12, 0.6, [0, 0.3, 0], '#d8372c', 10),
      post(0.17, 0.06, [0, 0.03, 0], '#8c2019', 10),
      ball(0.13, [0, 0.62, 0], '#d8372c'),
      painted(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 8).rotateZ(Math.PI / 2).translate(0, 0.42, 0), '#e8c14b'),
    ]),
    cabinet: join([
      block([1.1, 1.3, 0.42], [0, 0.73, 0], '#8fa39a'),
      block([1.18, 0.06, 0.5], [0, 1.41, 0], '#75877f'),
      block([1.16, 0.12, 0.46], [0, 0.06, 0], '#6b6f75'),
      ...[-0.27, 0.27].map((x) => block([0.5, 1.14, 0.02], [x, 0.74, 0.215], '#9db1a8')),
      block([0.2, 0.2, 0.02], [0.27, 1.06, 0.23], '#f2c230'),
      ...[0.3, 0.38, 0.46].map((y) => block([0.36, 0.025, 0.02], [-0.27, y, 0.23], '#56645e')),
    ]),
    planter: join([
      block([1.5, 0.5, 0.52], [0, 0.27, 0], '#cfc8bc'),
      block([1.58, 0.07, 0.6], [0, 0.53, 0], '#e6dfd2'),
      ...[-0.5, -0.1, 0.3, 0.55].map((x, i) => leaf(x, 0.72 + (i % 2) * 0.1, (i % 2) * 0.1 - 0.05, 0.29, ['#48702f', '#5b8738', '#3d6229', '#679440'][i])),
      ...[-0.6, -0.34, 0.06, 0.2, 0.46, 0.62].map((x, i) => leaf(x, 0.95 - (i % 3) * 0.1, 0.16, 0.07, ['#ff7aa2', '#ffc24d', '#ffffff', '#ff6f4d', '#ffd9e4', '#e94f8a'][i])),
    ]),
    scooter: makeParkedScooter(),
    bicycle: join([
      ...[0.52, -0.52].flatMap((z) => [
        painted(new THREE.TorusGeometry(0.33, 0.022, 5, 20).rotateY(Math.PI / 2).translate(0, 0.35, z), '#15171b'),
        ...[0, 1, 2].map((k) => bar([0, 0.35 - Math.cos((k * Math.PI) / 3) * 0.32, z - Math.sin((k * Math.PI) / 3) * 0.32], [0, 0.35 + Math.cos((k * Math.PI) / 3) * 0.32, z + Math.sin((k * Math.PI) / 3) * 0.32], 0.005, '#b7bec8')),
      ]),
      bar([0, 0.35, -0.52], [0, 0.35, -0.04], 0.018, '#ffffff'),
      bar([0, 0.35, -0.04], [0, 0.84, -0.2], 0.02, '#ffffff'),
      bar([0, 0.35, -0.52], [0, 0.78, -0.18], 0.016, '#ffffff'),
      bar([0, 0.35, -0.04], [0, 0.8, 0.36], 0.02, '#ffffff'),
      bar([0, 0.78, -0.18], [0, 0.82, 0.35], 0.02, '#ffffff'),
      bar([0, 0.35, 0.52], [0, 0.98, 0.32], 0.02, '#ffffff'),
      bar([-0.25, 1, 0.3], [0.25, 1, 0.3], 0.016, '#15171b'),
      block([0.14, 0.06, 0.26], [0, 0.88, -0.21], '#1b1d22'),
      block([0.34, 0.2, 0.24], [0, 0.82, 0.52], '#8a6238'),
    ]),
    /** Glass bus shelter, open to the road at +z. */
    shelter: join([
      block([4.4, 0.12, 1.7], [0, 2.56, 0.1], '#2a303a'),
      block([4.5, 0.06, 1.8], [0, 2.65, 0.1], '#e6ebf1'),
      ...[-2.05, 2.05].flatMap((x) => [block([0.09, 2.5, 0.09], [x, 1.25, -0.6], '#3b424d'), block([0.09, 2.5, 0.09], [x, 1.25, 0.6], '#3b424d')]),
      block([4.05, 1.7, 0.03], [0, 1.35, -0.6], '#86b3c4'),
      block([4.05, 0.05, 0.06], [0, 2.22, -0.6], '#3b424d'),
      block([2.5, 0.07, 0.42], [-0.5, 0.48, -0.32], '#a77a4a'),
      ...[-1.5, 0.5].map((x) => block([0.08, 0.46, 0.36], [x, 0.23, -0.32], '#3b424d')),
      block([0.14, 1.9, 1.1], [2.05, 1.25, 0], '#20252d'),
    ]),
    shelterAd: join([block([0.02, 1.7, 0.95], [1.97, 1.27, 0], '#ffb86b'), block([0.02, 1.7, 0.95], [2.13, 1.27, 0], '#5ed3ff'), block([3.6, 0.05, 0.08], [0, 2.48, 0.3], '#fff0cf'), block([2.4, 0.2, 0.04], [0, 2.4, 0.86], '#46e0c8')]),
    /** Umbrella, table and two chairs. */
    cafe: join([
      post(0.36, 0.05, [0, 0.74, 0], '#efe8da', 16),
      post(0.03, 2.3, [0, 1.15, 0], '#d9d2c4', 8),
      post(0.24, 0.05, [0, 0.03, 0], '#4a515c', 12),
      painted(new THREE.ConeGeometry(1.35, 0.5, 8, 1, true).translate(0, 2.35, 0), '#ffffff'),
      painted(new THREE.CylinderGeometry(1.36, 1.36, 0.14, 8, 1, true).translate(0, 2.04, 0), '#f6f0e4'),
      ball(0.05, [0, 2.63, 0], '#e3b04b'),
      post(0.05, 0.1, [0.16, 0.81, 0.08], '#ffffff', 8),
      post(0.05, 0.1, [-0.14, 0.81, -0.1], '#d88b4f', 8),
      ...[-1, 1].flatMap((s) => [
        block([0.4, 0.05, 0.4], [s * 0.78, 0.45, 0], '#b07a45'),
        block([0.05, 0.42, 0.4], [s * 0.98, 0.7, 0], '#b07a45'),
        ...[[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]].map(([x, z]) => block([0.03, 0.44, 0.03], [s * 0.78 + x, 0.22, z], '#2b3038')),
      ]),
    ]),
    manhole: join([post(0.36, 0.012, [0, 0.026, 0], '#4d5259', 18), post(0.3, 0.004, [0, 0.033, 0], '#383c42', 18), ...[-0.15, 0, 0.15].map((x) => block([0.05, 0.004, 0.42], [x, 0.036, 0], '#5d636b'))]),
    drain: join([block([0.7, 0.012, 0.32], [0, 0.024, 0], '#22252a'), ...[-0.28, -0.14, 0, 0.14, 0.28].map((x) => block([0.04, 0.012, 0.32], [x, 0.03, 0], '#5d636b'))]),
    signPost: join([post(0.05, 3.1, [0, 1.55, 0], '#2b3038'), ball(0.075, [0, 3.14, 0], '#e3b04b')]),
    bulb: new THREE.SphereGeometry(0.065, 6, 5),
    /** Paper lantern: a ribbed globe. */
    lantern: new THREE.SphereGeometry(0.26, 12, 9).scale(1, 0.82, 1),
  }
}

const SCOOTER = ['#d83a34', '#e9edf2', '#2b6cb8', '#1f2228', '#f0b429', '#2d9c8f', '#8f2f5d']
const UMBRELLA = ['#d8433b', '#f0a92e', '#22867f', '#e8e0cf', '#3d5fa8']
const FESTIVE = ['#ff5c7a', '#ffb547', '#3ee6d2', '#ffd86b', '#b48cff']

/** Names on the corner posts, both roads of every junction. */
const NAMES = [...AVENUE_NAMES, ...CROSS_NAMES, ...LANES.map((l) => l.name)]
const ROWS = NAMES.length

/** Things on the pavements and over the lanes: parked scooters, post boxes, bus shelters, café tables, strings of lights. */
export default function StreetDetails({ tier }: { tier: DeviceTier }) {
  const { city } = useMats()
  const own = useMemo(() => {
    const names = canvasTexture(512, 64 * ROWS, (ctx, w) => {
      NAMES.forEach((n, i) => {
        ctx.fillStyle = '#0f5a48'
        ctx.fillRect(0, i * 64, w, 64)
        ctx.strokeStyle = '#f4ead2'
        ctx.lineWidth = 3
        ctx.strokeRect(5, i * 64 + 5, w - 10, 54)
        ctx.fillStyle = '#fff8e6'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.font = '700 35px Sora, system-ui, sans-serif'
        ctx.fillText(n, w / 2, i * 64 + 34)
      })
    })
    return {
      ...makeShapes(),
      names,
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.08, side: THREE.DoubleSide }),
      light: new THREE.MeshBasicMaterial({ vertexColors: true }),
      plate: new THREE.MeshStandardMaterial({ map: names, roughness: 0.5, emissive: '#ffffff', emissiveMap: names, emissiveIntensity: 0.22, side: THREE.DoubleSide }),
      wire: new THREE.LineBasicMaterial({ color: '#171a20' }),
    }
  }, [])
  useDisposeOnUnmount(own)

  const data = useMemo(() => {
    const rand = seededRandom(909)
    const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]
    const b = { bollard: new Bag(), bin: new Bag(), postbox: new Bag(), hydrant: new Bag(), cabinet: new Bag(), planter: new Bag(), scooter: new Bag(), bicycle: new Bag(), shelter: new Bag(), cafe: new Bag(), manhole: new Bag(), drain: new Bag(), signPost: new Bag(), bulb: new Bag(), lantern: new Bag() }
    const wires: number[] = []
    const plates: { at: V3; turn: number; row: number }[] = []

    /** Fills the gaps between lamps and trees along one pavement. `out` points at the road. */
    const line = (at: (v: number, off: number) => [number, number], a: number, c: number, out: [number, number], seed: number) => {
      const n = Math.max(2, Math.round((c - a) / 9))
      const face = Math.atan2(out[0], out[1])
      let shelter = seed % 3 === 0
      for (let k = 0; k < n; k++) {
        const v = a + ((c - a) * (k + 0.5)) / n
        const [x, z] = at(v, 6.95)
        if (!clearOfDoors(x, z) || nearLane(x, z)) continue
        const put = (bag: Bag, along: number, off: number, turn = face, color?: string) => {
          const [px, pz] = at(v + along, off)
          bag.add([px, 0, pz], turn, color)
        }
        if (shelter && k > 0 && k < n - 1) {
          shelter = false
          put(b.shelter, 0, 7.15)
          put(b.bin, 2.75, 6.8)
          continue
        }
        const r = rand()
        if (r < 0.3) for (let i = 0; i < 2 + Math.floor(rand() * 3); i++) put(b.scooter, (i - 1.3) * 0.82, 7.05, face + (rand() - 0.5) * 0.2, pick(SCOOTER))
        else if (r < 0.42) for (let i = 0; i < 3; i++) put(b.bicycle, (i - 1) * 0.62, 7.05, face + (rand() - 0.5) * 0.12, pick(SCOOTER))
        else if (r < 0.66) {
          put(b.planter, -1, 6.75)
          put(b.planter, 1, 6.75)
        } else if (r < 0.76) {
          put(b.cabinet, 0, 6.8, face + Math.PI)
          put(b.hydrant, 1.2, 6.6)
        } else {
          put(b.bin, -0.5, 6.7)
          if (rand() < 0.5) put(b.postbox, 0.7, 6.75, face + Math.PI)
          else for (const d of [0.9, 2.2]) put(b.bollard, d, 6.5)
        }
        if (rand() < 0.45) put(b.manhole, 1.4, rand() < 0.5 ? 1.85 : 4.45)
        if (rand() < 0.6) put(b.drain, -2, 5.6, face + Math.PI)
      }
    }
    let seed = 0
    AVENUES.forEach((ax) => {
      for (const s of [1, -1]) for (const [a, c] of SPANS_Z) if (ax !== 0 || Math.abs(a + c) > 100) line((z, off) => [ax + s * off, z], a, c, [-s, 0], seed++)
    })
    for (const cz of CROSS) for (const s of [1, -1]) for (const [a, c] of SPANS_X) line((x, off) => [x, cz + s * off], a, c, [0, -s], seed++)

    // Corners: bollards guard the crossing, and a post names both roads.
    AVENUES.forEach((ax, i) =>
      CROSS.forEach((cz, j) => {
        for (const sx of [1, -1])
          for (const sz of [1, -1]) {
            for (const [dx, dz] of [[7.1, 9.2], [8.1, 8.1], [9.2, 7.1]]) b.bollard.add([ax + sx * dx, 0, cz + sz * dz])
          }
        for (const s of [1, -1]) {
          const [x, z] = [ax + s * 9, cz + s * 9]
          b.signPost.add([x, 0, z])
          plates.push({ at: [x, 2.9, z], turn: Math.PI / 2, row: i }, { at: [x, 2.62, z], turn: 0, row: AVENUE_NAMES.length + j })
        }
      }),
    )
    LANES.forEach((l, i) => {
      for (const z of [l.from - 0.6, l.to + 0.6]) plates.push({ at: [l.x, 4.1, z], turn: 0, row: AVENUE_NAMES.length + CROSS_NAMES.length + i })
    })

    /** A sagging wire with something hung along it. */
    const string = (a: V3, c: V3, sag: number, n: number, bag: Bag, drop: number, size = 1) => {
      const at = (t: number): V3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (c[2] - a[2]) * t]
      for (let k = 0; k < 12; k++) wires.push(...at(k / 12), ...at((k + 1) / 12))
      for (let k = 1; k < n; k++) {
        const [x, y, z] = at(k / n)
        bag.add([x, y - drop, z], 0, bag === b.lantern ? pick(FESTIVE) : '#ffe3ad', size)
      }
    }
    for (const l of LANES) {
      const bazaar = districtAt(l.x, (l.from + l.to) / 2) === 'bazaar'
      let side = 1
      for (let z = l.from + 2; z < l.to - 5; z += 4.5) {
        string([l.x - side * 3.3, 5.5, z], [l.x + side * 3.3, 5.5, z + 4.5], 0.55, 10, b.bulb, 0.08)
        if (bazaar) string([l.x - 3.3, 4.9, z + 2], [l.x + 3.3, 4.9, z + 2], 0.4, 4, b.lantern, 0.28)
        side = -side
      }
    }
    // Lanterns across the promenade, from lamp to lamp.
    for (const p of LAMPS) {
      const [x, , z] = p.position
      if (Math.abs(z - 5.8) > 0.05 || Math.abs(x) < 36) continue
      if (!LAMPS.some((q) => Math.abs(q.position[0] - x) < 0.1 && Math.abs(q.position[2] + 5.8) < 0.05)) continue
      string([x, 5.5, 5.8], [x, 5.5, -5.8], 0.75, 7, b.lantern, 0.3)
    }
    // Café tables on the promenade, in the gaps between its trees.
    for (const [a, c] of [[-146, -98], [-70, -38], [38, 70], [98, 146]])
      for (const s of [1, -1])
        for (let x = a + 4, k = 0; x < c; x += 8, k++) {
          if (!clearOfDoors(x, s * 5.6, 12) || nearLane(x, s * 8) || !isOpen(x, s * 5.6, 1) || k % 2) continue
          b.cafe.add([x, 0, s * 5.7], Math.PI / 2 + rand() * 0.6, pick(UMBRELLA))
        }

    const wire = new THREE.BufferGeometry()
    wire.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3))
    const plate = new THREE.BufferGeometry()
    const pos: number[] = []
    const uv: number[] = []
    const v = new THREE.Vector3()
    for (const p of plates) {
      const m = mat4(p.at, p.turn)
      const wide = p.row >= AVENUE_NAMES.length + CROSS_NAMES.length ? 3 : 1.75
      const high = wide / 8
      for (const side of [1, -1]) {
        const corner = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]
        for (const [cx, cy] of corner) {
          v.set((side * cx * wide) / 2, (cy * high) / 2, side * 0.02).applyMatrix4(m)
          pos.push(v.x, v.y, v.z)
          uv.push((cx + 1) / 2, 1 - (p.row + (1 - cy) / 2) / ROWS)
        }
      }
    }
    plate.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    plate.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    plate.computeVertexNormals()
    return { b, wire, plate }
  }, [])
  useDisposeOnUnmount({ a: data.wire, b: data.plate })

  const { b } = data
  const k = tier === 'mobile' ? 0.5 : tier === 'tablet' ? 0.75 : 1
  const draw = (name: Exclude<keyof typeof b, 'bulb' | 'lantern'>, reach: number, shadows = false) => (
    <NearInstances key={name} geometry={own[name]} material={own.paint} matrices={b[name].m} colors={b[name].c} reach={reach * k} shadows={shadows && tier === 'desktop'} />
  )
  return (
    <group>
      {draw('bollard', 70)}
      {draw('bin', 80)}
      {draw('postbox', 100, true)}
      {draw('hydrant', 60)}
      {draw('cabinet', 90)}
      {draw('planter', 100, true)}
      {draw('scooter', 85, true)}
      {draw('bicycle', 60)}
      {draw('shelter', 150, true)}
      {draw('cafe', 130, true)}
      {draw('manhole', 60)}
      {draw('drain', 50)}
      {draw('signPost', 90)}
      <NearInstances geometry={own.shelterAd} material={own.light} matrices={b.shelter.m} reach={170 * k} />
      <NearInstances geometry={own.bulb} material={city.lamp} matrices={b.bulb.m} reach={140 * k} />
      <NearInstances geometry={own.lantern} material={city.sign} matrices={b.lantern.m} colors={b.lantern.c} reach={260 * k} />
      <lineSegments geometry={data.wire} material={own.wire} raycast={() => undefined} />
      <mesh geometry={data.plate} material={own.plate} raycast={() => undefined} />
    </group>
  )
}
