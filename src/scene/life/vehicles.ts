import * as THREE from 'three'
import { block, cabin, join, painted } from '../paint'

// Simple vehicles, all facing +z with their wheels on y = 0. White parts take the colour of each
// vehicle; `lamps` are drawn separately so they can glow.

const GLASS = '#1a2533'
const TYRE = '#14161b'
const wheels = (track: number, at: number[], r: number) =>
  at.flatMap((z) => [1, -1].map((s) => painted(new THREE.CylinderGeometry(r, r, 0.24, 10).rotateZ(Math.PI / 2).translate(s * track, r, z), TYRE)))
const lamps = (w: number, y: number, front: number, back: number) =>
  join([1, -1].flatMap((s) => [block([0.34, 0.16, 0.06], [s * w, y, front], '#fff2d0'), block([0.36, 0.14, 0.06], [s * w, y + 0.06, -back], '#ff2a1c')]))

export interface VehicleShape {
  body: THREE.BufferGeometry
  lamps: THREE.BufferGeometry
}

export const makeCar = (): VehicleShape => ({
  body: join([
    cabin([1.72, 0.62, 4.1], [0, 0.66, 0], 0.16, 0.1, 0.05, '#ffffff'),
    cabin([1.5, 0.56, 2.3], [0, 1.2, -0.25], 0.62, 0.4, 0.14, GLASS),
    block([1.16, 0.05, 1.2], [0, 1.49, -0.35], '#ffffff'),
    block([1.74, 0.14, 4.16], [0, 0.4, 0], '#22262e'),
    ...wheels(0.78, [1.28, -1.28], 0.33),
  ]),
  lamps: lamps(0.6, 0.72, 2.03, 2.03),
})

/** Black and yellow, with a lit sign on the roof. */
export const makeTaxi = (): VehicleShape => ({
  body: join([
    cabin([1.72, 0.66, 4.1], [0, 0.67, 0], 0.12, 0.08, 0.05, '#17181c'),
    cabin([1.52, 0.62, 2.4], [0, 1.24, -0.25], 0.5, 0.35, 0.12, GLASS),
    block([1.26, 0.08, 1.5], [0, 1.57, -0.3], '#f7b512'),
    block([1.75, 0.12, 4.12], [0, 0.82, 0], '#f7b512'),
    ...wheels(0.78, [1.28, -1.28], 0.33),
  ]),
  lamps: join([lamps(0.6, 0.72, 2.03, 2.03), block([0.6, 0.2, 0.18], [0, 1.7, -0.2], '#ffd24a')]),
})

/** Auto-rickshaw: green and yellow, three wheels, open sides. */
export const makeAuto = (): VehicleShape => ({
  body: join([
    cabin([1.24, 0.62, 2.2], [0, 0.62, -0.1], 0.3, 0.02, 0.04, '#1f7a44'),
    cabin([1.22, 0.36, 2.1], [0, 1.62, -0.2], 0.34, 0.06, 0.12, '#f7c21a'),
    block([1.1, 0.5, 0.06], [0, 1.2, 0.74], GLASS),
    block([1.16, 0.56, 0.1], [0, 1.2, -1.14], '#1f7a44'),
    ...[1, -1].map((s) => block([0.06, 0.6, 0.06], [s * 0.54, 1.18, -0.2], '#16181d')),
    block([0.9, 0.4, 0.4], [0, 1.05, -0.8], '#2a2d35'),
    painted(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 10).rotateZ(Math.PI / 2).translate(0, 0.22, 0.95), TYRE),
    ...wheels(0.52, [-0.75], 0.24),
  ]),
  lamps: join([block([0.22, 0.2, 0.06], [0, 0.78, 1.06], '#fff2d0'), ...[1, -1].map((s) => block([0.16, 0.12, 0.05], [s * 0.46, 0.66, -1.22], '#ff2a1c'))]),
})

export const makeBus = (): VehicleShape => ({
  body: join([
    cabin([2.46, 2.5, 10.4], [0, 1.72, 0], 0.22, 0.06, 0.03, '#ffffff'),
    block([2.5, 0.92, 9.2], [0, 2.0, -0.2], GLASS),
    block([2.2, 1.3, 0.1], [0, 1.95, 5.16], GLASS),
    block([2.52, 0.22, 10.42], [0, 1.1, 0], '#f2f4f8'),
    block([1.9, 0.26, 3.2], [0, 3.06, -1.6], '#d5dae2'),
    block([2.5, 0.2, 10.44], [0, 0.5, 0], '#22262e'),
    ...wheels(1.12, [3.3, -2.9], 0.5),
  ]),
  lamps: join([lamps(0.9, 0.8, 5.24, 5.24), block([1.7, 0.26, 0.06], [0, 2.82, 5.14], '#ffb347')]),
})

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
