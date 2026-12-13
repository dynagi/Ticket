import * as THREE from 'three'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { block, cabin, join, painted } from '../paint'

// Vehicles, all facing +z with their wheels on y = 0. White parts take the colour of each vehicle;
// `lamps` are drawn separately so they can glow.

const GLASS = '#1a2533'
const TYRE = '#14161b'
const TRIM = '#1f2329'
const CHROME = '#c6ccd4'
type V2 = [number, number]
type V3 = [number, number, number]

/** A rolled shell: a side view, drawn as [forwards, up], given width and soft edges. `lean` draws the sides in above `belt`. */
function shell(side: THREE.Shape, width: number, soft: number, color: string, belt = 99, lean = 0, curve = 5) {
  const g = new THREE.ExtrudeGeometry(side, { depth: width - soft * 2, bevelEnabled: soft > 0, bevelSize: soft, bevelOffset: -soft, bevelThickness: soft, bevelSegments: 2, curveSegments: curve })
  // Forwards was x and sideways was z: turn it to face +z.
  g.translate(0, 0, -(width - soft * 2) / 2).rotateY(-Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) > belt) p.setX(i, p.getX(i) * (1 - (p.getY(i) - belt) * lean))
  return painted(toCreasedNormals(g, 0.7), color)
}
/** Straight lines through the points, and one smooth curve through those between two 'smooth' marks. */
function outline(points: (V2 | 'smooth')[]) {
  const s = new THREE.Shape()
  let curve: THREE.Vector2[] | null = null
  s.moveTo(...(points[0] as V2))
  const flush = () => {
    if (curve) s.splineThru(curve)
    curve = null
  }
  for (const p of points.slice(1)) {
    if (p === 'smooth') {
      if (curve) flush()
      else curve = []
      continue
    }
    if (curve) curve.push(new THREE.Vector2(...p))
    else s.lineTo(...p)
  }
  flush()
  return s
}
const disc = (r: number, wide: number, [x, y, z]: V3, color: string, sides: number) => painted(new THREE.CylinderGeometry(r, r, wide, sides).rotateZ(Math.PI / 2).translate(x, y, z), color)
/** Tyre, rim and five spokes, on both sides. */
const wheels = (track: number, at: number[], r: number, wide = 0.24) =>
  at.flatMap((z) =>
    [1, -1].flatMap((s) => [
      disc(r, wide, [s * track, r, z], TYRE, 16),
      disc(r * 0.64, wide + 0.02, [s * track, r, z], '#2a2f37', 12),
      ...[0, 1, 2, 3, 4].map((k) => painted(new THREE.BoxGeometry(0.03, r * 0.6, r * 0.15).translate(0, r * 0.32, 0).rotateX((k / 5) * Math.PI * 2).translate(s * (track + wide / 2), r, z), CHROME)),
      disc(r * 0.16, wide + 0.06, [s * track, r, z], CHROME, 8),
    ]),
  )
const both = (make: (s: 1 | -1) => THREE.BufferGeometry[]) => [...make(1), ...make(-1)]

export interface VehicleShape {
  body: THREE.BufferGeometry
  lamps: THREE.BufferGeometry
}

/** Four-door car. Taxis share everything but their paint. */
function saloon(paint: string, roof: string) {
  const arch = 0.4
  const body = outline([[-2.06, 0.3], [-2.1, 0.62], 'smooth', [-2.04, 0.9], [-1.9, 0.99], [-1.3, 1.02], [0.75, 0.97], [1.45, 0.88], [1.95, 0.74], [2.1, 0.56], 'smooth', [2.08, 0.3]])
  // The underside runs nose to tail here, so the arches are cut in that order.
  for (const z of [1.28, -1.28]) {
    body.lineTo(z + arch, 0.3)
    body.absarc(z, 0.33, arch, 0, Math.PI, false)
  }
  const glass = outline([[-1.62, 0.96], 'smooth', [-1.25, 1.3], [-0.85, 1.44], [-0.2, 1.48], [0.2, 1.42], [0.62, 1.2], [0.98, 0.93], 'smooth'])
  const top = outline([[-1.1, 1.4], 'smooth', [-0.75, 1.49], [-0.25, 1.515], [0.16, 1.47], 'smooth', [0.1, 1.42], [-0.25, 1.45], [-0.8, 1.42]])
  return [
    shell(body, 1.76, 0.08, paint, 0.7, 0.12),
    shell(glass, 1.56, 0.05, GLASS, 0.96, 0.3),
    shell(top, 1.4, 0.04, roof),
    block([1.6, 0.16, 3.9], [0, 0.32, 0], TRIM),
    ...both((s) => [
      // Pillar between the doors, shut lines, handles, sills and mirrors.
      painted(new THREE.BoxGeometry(0.03, 0.5, 0.09).rotateZ(s * 0.27).translate(s * 0.735, 1.2, -0.3), roof),
      block([0.012, 0.56, 0.018], [s * 0.872, 0.68, 0.62], TRIM),
      block([0.012, 0.6, 0.018], [s * 0.872, 0.68, -0.3], TRIM),
      block([0.03, 0.035, 0.17], [s * 0.87, 0.82, -0.08], CHROME),
      block([0.03, 0.035, 0.17], [s * 0.87, 0.82, -0.98], CHROME),
      block([0.05, 0.09, 1.7], [s * 0.86, 0.34, 0], TRIM),
      block([0.2, 0.13, 0.1], [s * 0.94, 1.03, 0.66], paint),
    ]),
    // Bumpers, grille and number plates.
    block([1.5, 0.13, 0.08], [0, 0.4, 2.08], TRIM),
    block([0.86, 0.14, 0.05], [0, 0.61, 2.07], '#0f1216'),
    ...[0.57, 0.62, 0.67].map((y) => block([0.82, 0.014, 0.05], [0, y, 2.085], CHROME)),
    block([1.5, 0.13, 0.08], [0, 0.4, -2.07], TRIM),
    block([0.46, 0.11, 0.03], [0, 0.42, 2.13], '#f4f5f2'),
    block([0.46, 0.11, 0.03], [0, 0.7, -2.1], '#f4f5f2'),
    ...wheels(0.76, [1.28, -1.28], 0.33),
  ]
}
/** Electric: one bar of light across each end, and a thread of it along the sills. */
const saloonLamps = () => [
  block([1.46, 0.05, 0.1], [0, 0.76, 2], '#eaf6ff'),
  block([1.5, 0.06, 0.08], [0, 0.84, -2.06], '#ff2a1c'),
  ...[1, -1].flatMap((s) => [block([0.26, 0.12, 0.12], [s * 0.64, 0.66, 2.02], '#fff2d0'), block([0.02, 0.03, 1.7], [s * 0.89, 0.32, 0], '#35e8d6')]),
]

export const makeCar = (): VehicleShape => ({ body: join(saloon('#ffffff', '#ffffff')), lamps: join(saloonLamps()) })

/** Black and yellow, with a lit sign on the roof. */
export const makeTaxi = (): VehicleShape => ({
  body: join([
    ...saloon('#17181c', '#f7b512'),
    ...both((s) => [block([0.02, 0.13, 3.1], [s * 0.872, 0.74, -0.1], '#f7b512')]),
    ...[-1.2, -0.4, 0.4, 1.2].map((x) => block([0.04, 0.03, 1.5], [x * 0.45, 1.54, -0.45], TRIM)),
  ]),
  lamps: join([...saloonLamps(), block([0.6, 0.18, 0.18], [0, 1.62, 0], '#ffd24a')]),
})

/** A seated driver, for vehicles with open sides. */
const rider = (y: number, z: number, shirt: string, hat: string) => [
  painted(new THREE.CapsuleGeometry(0.17, 0.34, 3, 8).scale(1.1, 1, 0.75).translate(0, y + 0.3, z), shirt),
  painted(new THREE.SphereGeometry(0.125, 10, 8).translate(0, y + 0.76, z + 0.02), '#8d5524'),
  painted(new THREE.SphereGeometry(0.145, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(0, y + 0.79, z - 0.01), hat),
  ...both((s) => [
    painted(new THREE.CapsuleGeometry(0.05, 0.44, 2, 6).rotateX(-1.15).translate(s * 0.23, y + 0.36, z + 0.24), shirt),
    painted(new THREE.CapsuleGeometry(0.075, 0.34, 2, 6).rotateX(1.5).translate(s * 0.12, y + 0.02, z + 0.2), '#2b3447'),
    painted(new THREE.CapsuleGeometry(0.06, 0.34, 2, 6).translate(s * 0.13, y - 0.2, z + 0.42), '#2b3447'),
  ]),
]

/** Auto-rickshaw: green and yellow, three wheels, open sides. */
export const makeAuto = (): VehicleShape => {
  const tub = outline([[-1.22, 0.34], 'smooth', [-1.26, 0.7], [-1.16, 1.0], 'smooth', [-0.42, 1.0], [-0.36, 0.46], [0.46, 0.46], 'smooth', [0.6, 0.9], [0.74, 1.04], [0.92, 0.94], [1.06, 0.6], [1.02, 0.36], 'smooth'])
  const hood = outline([[-1.2, 1.0], 'smooth', [-1.26, 1.5], [-1.0, 1.78], [-0.3, 1.86], [0.4, 1.8], [0.78, 1.66], 'smooth', [0.76, 1.6], [0.34, 1.7], [-0.3, 1.74], [-0.88, 1.67], [-1.08, 1.45], [-1.08, 1.0]])
  return {
    body: join([
      shell(tub, 1.26, 0.07, '#1f7a44', 0.6, 0.1),
      shell(hood, 1.26, 0.07, '#f7c21a', 1.5, 0.25),
      painted(new THREE.BoxGeometry(1.02, 0.62, 0.03).rotateX(-0.1).translate(0, 1.36, 0.74), '#5f7f8e'),
      block([1.1, 0.05, 2.1], [0, 0.44, -0.1], TRIM),
      block([1.0, 0.16, 0.42], [0, 0.82, -0.66], '#2a2d35'),
      block([0.5, 0.12, 0.3], [0, 0.78, 0.06], '#2a2d35'),
      ...both((s) => [
        block([0.045, 0.66, 0.045], [s * 0.56, 1.36, 0.72], TRIM),
        block([0.045, 0.8, 0.045], [s * 0.57, 1.36, -0.34], TRIM),
        block([0.03, 0.05, 0.76], [s * 0.6, 0.98, -0.74], '#f7c21a'),
        block([0.03, 0.1, 0.09], [s * 0.66, 1.26, 0.8], TRIM),
      ]),
      ...rider(0.84, 0.04, '#b99a63', '#17120f'),
      block([0.6, 0.04, 0.04], [0, 1.1, 0.42], TRIM),
      block([0.4, 0.1, 0.02], [0, 0.52, -1.28], '#f6d24a'),
      painted(new THREE.TorusGeometry(0.25, 0.035, 5, 12, Math.PI).rotateY(Math.PI / 2).translate(0, 0.28, 0.98), '#1f7a44'),
      disc(0.22, 0.12, [0, 0.22, 0.98], TYRE, 14),
      disc(0.12, 0.14, [0, 0.22, 0.98], CHROME, 10),
      ...wheels(0.54, [-0.78], 0.24, 0.14),
    ]),
    lamps: join([
      painted(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12).rotateX(Math.PI / 2).translate(0, 0.8, 1.06), '#fff2d0'),
      ...[1, -1].map((s) => block([0.14, 0.12, 0.05], [s * 0.48, 0.72, -1.27], '#ff2a1c')),
    ]),
  }
}

/** Low-floor city bus: separate windows, two doors, route board, mirrors. */
export const makeBus = (): VehicleShape => {
  // Drawn from the front, then given length.
  const face = new THREE.Shape()
  const [w, lo, hi, r] = [1.25, 0.42, 2.98, 0.22]
  face.moveTo(-w, lo)
  face.lineTo(-w, hi - r)
  face.absarc(-w + r, hi - r, r, Math.PI, Math.PI / 2, true)
  face.absarc(w - r, hi - r, r, Math.PI / 2, 0, true)
  face.lineTo(w, lo)
  face.closePath()
  const hull = new THREE.ExtrudeGeometry(face, { depth: 10.1, bevelEnabled: true, bevelSize: 0.14, bevelOffset: -0.14, bevelThickness: 0.16, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, -5.05)
  return {
    body: join([
      painted(toCreasedNormals(hull, 0.7), '#ffffff'),
      painted(new THREE.BoxGeometry(2.2, 1.36, 0.06).translate(0, 1.86, 5.2), GLASS),
      block([2.1, 0.8, 0.06], [0, 2.1, -5.2], GLASS),
      ...both((s) => [
        block([0.03, 0.94, 8.6], [s * 1.25, 2.06, -0.6], GLASS),
        ...[-4.2, -2.8, -1.4, 0, 1.4, 2.8].map((z) => block([0.04, 0.94, 0.07], [s * 1.255, 2.06, z], '#e9edf2')),
        block([0.04, 0.03, 8.6], [s * 1.256, 2.3, -0.6], '#3a4350'),
        block([0.03, 0.24, 10], [s * 1.25, 1.3, 0], '#f2f4f8'),
        block([0.03, 0.06, 10], [s * 1.252, 1.1, 0], '#f2b632'),
        block([0.03, 0.22, 10], [s * 1.25, 0.5, 0], TRIM),
        ...[3.1, -2.9].map((z) => painted(new THREE.CylinderGeometry(0.62, 0.62, 0.04, 16).rotateZ(Math.PI / 2).translate(s * 1.245, 0.56, z), '#0d0f12')),
        block([0.1, 0.4, 0.16], [s * 1.46, 2.2, 5.28], TRIM),
        block([0.24, 0.04, 0.04], [s * 1.34, 2.42, 5.28], TRIM),
      ]),
      // Doors, on the pavement side.
      ...[4.2, -0.6].flatMap((z) => [block([0.05, 2.06, 1.1], [1.25, 1.56, z], '#27303c'), ...[-0.28, 0.28].map((d) => block([0.06, 1.8, 0.46], [1.255, 1.6, z + d], '#4d6476'))]),
      block([1.9, 0.24, 2.6], [0, 3.06, -1.8], '#d5dae2'),
      block([1.2, 0.14, 1], [0, 3.02, 1.8], '#b7bec8'),
      block([2.3, 0.24, 0.1], [0, 0.5, 5.2], TRIM),
      ...both((s) => [painted(new THREE.BoxGeometry(0.02, 0.66, 0.02).rotateZ(s * 0.7).translate(s * 0.3, 1.5, 5.25), '#0c0e11')]),
      block([0.5, 0.12, 0.03], [0, 0.66, 5.24], '#f6d24a'),
      ...wheels(1.12, [3.1, -2.9], 0.5, 0.28),
    ]),
    lamps: join([
      ...[1, -1].flatMap((s) => [block([0.36, 0.2, 0.06], [s * 0.9, 0.86, 5.22], '#fff2d0'), block([0.2, 0.42, 0.06], [s * 1.02, 1.1, -5.22], '#ff2a1c')]),
      block([1.7, 0.24, 0.05], [0, 2.68, 5.22], '#ffb347'),
      block([0.03, 0.2, 1.3], [1.27, 2.68, 2.2], '#ffb347'),
      block([1.9, 0.02, 8.4], [0, 2.1, -0.4], '#fff0d0'),
    ]),
  }
}

const tube = (a: V3, b: V3, r: number, color: string) => {
  const from = new THREE.Vector3(...a)
  const to = new THREE.Vector3(...b)
  const g = new THREE.CylinderGeometry(r, r, from.distanceTo(to), 6)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()))
  return painted(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), color)
}
/** Parts of a scooter, parked or ridden. */
const scooterParts = () => {
  const rear = outline([[-0.84, 0.5], 'smooth', [-0.82, 0.74], [-0.5, 0.82], [0.0, 0.74], [0.08, 0.5], [0.1, 0.36], 'smooth', [-0.2, 0.3], [-0.6, 0.42]])
  const shield = outline([[0.1, 0.3], [0.42, 0.3], 'smooth', [0.5, 0.6], [0.44, 0.96], 'smooth', [0.36, 0.96], 'smooth', [0.42, 0.6], [0.34, 0.4], [0.1, 0.36], 'smooth'])
  return [
    shell(rear, 0.38, 0.07, '#ffffff', 0.6, 0.4),
    shell(shield, 0.4, 0.02, '#ffffff'),
    shell(outline([[-0.8, 0.8], 'smooth', [-0.5, 0.88], [-0.3, 0.84], [0, 0.86], 'smooth', [0.02, 0.78], [-0.76, 0.76]]), 0.3, 0.04, '#1b1d22'),
    ...[0.6, -0.56].flatMap((z) => [disc(0.22, 0.1, [0, 0.22, z], TYRE, 14), disc(0.12, 0.12, [0, 0.22, z], CHROME, 10)]),
    painted(new THREE.SphereGeometry(0.2, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.45, 0.7, 1.15).translate(0, 0.34, 0.6), '#ffffff'),
    tube([0, 0.24, 0.6], [0, 0.98, 0.38], 0.035, '#3a4049'),
    tube([-0.32, 1.02, 0.32], [0.32, 1.02, 0.32], 0.022, '#15171b'),
    painted(new THREE.SphereGeometry(0.14, 10, 7).scale(1.05, 0.85, 0.8).translate(0, 1, 0.4), '#ffffff'),
    ...both((s) => [tube([s * 0.22, 1.02, 0.34], [s * 0.3, 1.22, 0.3], 0.01, '#3a4049'), block([0.12, 0.08, 0.02], [s * 0.31, 1.25, 0.3], '#2b3038')]),
    block([0.2, 0.1, 0.02], [0, 0.5, -0.86], '#f4f5f2'),
  ]
}
export const makeParkedScooter = () =>
  join([...scooterParts(), tube([-0.12, 0.3, 0], [-0.24, 0, 0.04], 0.018, '#3a4049'), disc(0.07, 0.01, [0, 1, 0.5], '#fff6de', 8), block([0.2, 0.06, 0.04], [0, 0.68, -0.82], '#c0261c')])

/** Scooter with a rider in a helmet. */
export const makeScooter = (): VehicleShape => ({
  body: join([...scooterParts(), ...rider(0.9, -0.26, '#d9dfe8', '#ffffff')]),
  lamps: join([painted(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 10).rotateX(Math.PI / 2).translate(0, 1, 0.52), '#fff2d0'), block([0.2, 0.07, 0.04], [0, 0.68, -0.84], '#ff2a1c')]),
})

/** The same vehicles for further off: a few plain blocks each. */
export const FAR_BODIES = {
  car: () => join([
    cabin([1.72, 0.62, 4.1], [0, 0.66, 0], 0.16, 0.1, 0.05, '#ffffff'),
    cabin([1.5, 0.56, 2.3], [0, 1.2, -0.25], 0.62, 0.4, 0.14, GLASS),
    block([1.16, 0.05, 1.2], [0, 1.49, -0.35], '#ffffff'),
    block([1.74, 0.14, 4.16], [0, 0.4, 0], '#22262e'),
    ...plainWheels(0.78, [1.28, -1.28], 0.33),
  ]),
  taxi: () => join([
    cabin([1.72, 0.66, 4.1], [0, 0.67, 0], 0.12, 0.08, 0.05, '#17181c'),
    cabin([1.52, 0.62, 2.4], [0, 1.24, -0.25], 0.5, 0.35, 0.12, GLASS),
    block([1.26, 0.08, 1.5], [0, 1.57, -0.3], '#f7b512'),
    block([1.75, 0.12, 4.12], [0, 0.82, 0], '#f7b512'),
    ...plainWheels(0.78, [1.28, -1.28], 0.33),
  ]),
  auto: () => join([
    cabin([1.24, 0.62, 2.2], [0, 0.62, -0.1], 0.3, 0.02, 0.04, '#1f7a44'),
    cabin([1.22, 0.36, 2.1], [0, 1.62, -0.2], 0.34, 0.06, 0.12, '#f7c21a'),
    block([1.1, 0.5, 0.06], [0, 1.2, 0.74], GLASS),
    block([1.16, 0.56, 0.1], [0, 1.2, -1.14], '#1f7a44'),
    ...[1, -1].map((s) => block([0.06, 0.6, 0.06], [s * 0.54, 1.18, -0.2], '#16181d')),
    block([0.9, 0.4, 0.4], [0, 1.05, -0.8], '#2a2d35'),
    painted(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 10).rotateZ(Math.PI / 2).translate(0, 0.22, 0.95), TYRE),
    ...plainWheels(0.52, [-0.75], 0.24),
  ]),
  bus: () => join([
    cabin([2.46, 2.5, 10.4], [0, 1.72, 0], 0.22, 0.06, 0.03, '#ffffff'),
    block([2.5, 0.92, 9.2], [0, 2.0, -0.2], GLASS),
    block([2.2, 1.3, 0.1], [0, 1.95, 5.16], GLASS),
    block([2.52, 0.22, 10.42], [0, 1.1, 0], '#f2f4f8'),
    block([1.9, 0.26, 3.2], [0, 3.06, -1.6], '#d5dae2'),
    block([2.5, 0.2, 10.44], [0, 0.5, 0], '#22262e'),
    ...plainWheels(1.12, [3.3, -2.9], 0.5),
  ]),
  bike: () => join([
    cabin([0.36, 0.5, 1.4], [0, 0.6, -0.1], 0.3, 0.1, 0.1, '#ffffff'),
    block([0.4, 0.6, 0.28], [0, 1.2, -0.26], '#d9dfe8'),
    block([0.24, 0.26, 0.26], [0, 1.68, -0.24], '#ffffff'),
    ...[0.6, -0.56].map((z) => disc(0.22, 0.1, [0, 0.22, z], TYRE, 8)),
  ]),
}
const plainWheels = (track: number, at: number[], r: number) => at.flatMap((z) => [1, -1].map((s) => disc(r, 0.24, [s * track, r, z], TYRE, 8)))

/** Mirrored shapes need their triangles turned round again. */
function flip(g: THREE.BufferGeometry) {
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  for (const attribute of [g.attributes.position, g.attributes.normal] as THREE.BufferAttribute[]) {
    for (let i = 0; i < attribute.count; i += 3) {
      a.fromBufferAttribute(attribute, i + 1)
      b.fromBufferAttribute(attribute, i + 2)
      attribute.setXYZ(i + 1, b.x, b.y, b.z)
      attribute.setXYZ(i + 2, a.x, a.y, a.z)
    }
  }
}

/** Jet airliner about 34 m long, nose towards +z, with the airline's colour on its tail and engines. */
export function makeAirliner(livery: string) {
  const white = '#f5f8fc'
  const tube = new THREE.LatheGeometry(
    [[0, -17], [0.5, -16.4], [1.15, -13], [1.75, -8], [1.9, -3], [1.9, 11], [1.7, 13.6], [1.2, 15.6], [0.55, 16.7], [0, 17]].map(([x, y]) => new THREE.Vector2(x, y)),
    18,
  ).rotateX(Math.PI / 2)
  // Drawn flat: `out` along the wing, then towards the nose.
  const wing = (span: number, root: number, tip: number, sweep: number, thick: number) => {
    const s = new THREE.Shape([new THREE.Vector2(0, root / 2), new THREE.Vector2(span, root / 2 - sweep), new THREE.Vector2(span, root / 2 - sweep - tip), new THREE.Vector2(0, -root / 2)])
    return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false })
  }
  const parts = [painted(tube.translate(0, 3.6, 0), white)]
  for (const k of [1, -1]) {
    const main = wing(15.5, 6.2, 1.6, 7.2, 0.32).rotateX(Math.PI / 2)
    const tail = wing(5.6, 2.8, 1.1, 2.8, 0.2).rotateX(Math.PI / 2)
    if (k < 0) for (const g of [main, tail]) flip(g.scale(-1, 1, 1))
    parts.push(painted(main.rotateZ(k * 0.08).translate(0, 3.1, 0.6), '#dbe2ec'), painted(tail.translate(0, 4.4, -14), '#dbe2ec'))
    parts.push(painted(new THREE.CylinderGeometry(0.95, 0.75, 3.4, 14).rotateX(Math.PI / 2).translate(k * 5.4, 1.9, 1.6), livery))
    parts.push(block([0.34, 1.6, 0.5], [k * 2.6, 0.9, -1.4], '#2b3038'))
    parts.push(block([0.06, 0.42, 20], [k * 1.87, 4.05, 1], '#1c2a3c'))
  }
  // The fin: up instead of out.
  const fin = wing(6, 4.4, 2, 3.6, 0.26).rotateX(Math.PI / 2).rotateZ(Math.PI / 2)
  parts.push(painted(fin.translate(-0.13, 5, -13.4), livery))
  parts.push(block([0.3, 1.8, 0.5], [0, 0.9, 11.6], '#2b3038'), block([2, 0.5, 0.7], [0, 4.5, 14.6], '#1c2a3c'))
  return join(parts)
}

/** One railway coach, 19 m long. */
export const makeCoach = (stripe: string, engine = false) =>
  join([
    cabin([2.9, 2.9, 19], [0, 2.35, 0], engine ? 2.4 : 0.05, 0.05, 0.05, '#eef1f6'),
    block([2.96, 0.95, engine ? 15 : 17.6], [0, 2.75, engine ? -1.4 : 0], GLASS),
    block([2.98, 0.5, 18.9], [0, 1.45, 0], stripe),
    block([2.4, 0.16, engine ? 15 : 18], [0, 3.86, engine ? -1.6 : 0], '#aeb6c2'),
    block([2.6, 0.5, 18.6], [0, 0.65, 0], '#22262e'),
    ...[-6.6, 6.6].map((z) => block([2.3, 0.6, 2.6], [0, 0.3, z], '#15171b')),
  ])
