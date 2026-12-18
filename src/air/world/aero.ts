// The shapes an airliner is made of. Kept apart from the models so both the parked aircraft on the
// apron and the one you board are cut from the same pattern.

import * as THREE from 'three'

/**
 * A wing, tailplane or fin as a flat planform: a long root chord at the body tapering to a short
 * tip chord, swept back as it goes out. Built lying in the x–z plane with the root at x = 0 and the
 * leading edge towards +z, so it can be tilted for dihedral and mirrored for the other side.
 */
export function wingGeometry(halfSpan: number, root: number, tip: number, sweep: number, thickness: number) {
  const shape = new THREE.Shape()
  shape.moveTo(0, root / 2)
  shape.lineTo(halfSpan, root / 2 - sweep)
  shape.lineTo(halfSpan, root / 2 - sweep - tip)
  shape.lineTo(0, -root / 2)
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelSize: thickness * 0.4, bevelThickness: thickness * 0.4, bevelSegments: 2 })
  // Extruded along z, then laid flat so the thickness becomes the wing's own thickness.
  geo.rotateX(Math.PI / 2)
  geo.translate(0, thickness / 2, 0)
  geo.computeVertexNormals()
  return geo
}

/**
 * Half a fuselage profile, as a lathe: a rounded nose, a straight tube and a tail cone that lifts
 * as it tapers. `length` runs along the aircraft, `radius` is the tube; `nose` and `round` shape
 * the nose.
 */
export function fuselageGeometry(length: number, radius: number, steps = 22, nose = 0.165, round = 0.72) {
  const points: THREE.Vector2[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    // 0 at the tail, 1 at the nose.
    let r: number
    if (t < 0.22) r = radius * Math.pow(t / 0.22, 0.62) * 0.92 + 0.06
    // The nose: `nose` is how much of the length it takes, `round` how full it stays — lower is
    // blunter, as a 747's is.
    else if (t > 1 - nose) r = radius * Math.pow(Math.max(0, 1 - Math.pow((t - (1 - nose)) / nose, 2)), round)
    else r = radius
    points.push(new THREE.Vector2(Math.max(0.02, r), (t - 0.5) * length))
  }
  const geo = new THREE.LatheGeometry(points, 26)
  // The lathe turns about Y; lay it down so the aircraft's length runs along z, nose at +z.
  geo.rotateX(Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

/** Where the cabin windows sit along one side of a fuselage of this length. */
export function windowLine(length: number, radius: number, pitch = 0.82) {
  const from = -length * 0.3
  const to = length * 0.34
  const seats: { z: number; x: number; y: number }[] = []
  for (let z = from; z <= to; z += pitch) seats.push({ z, x: radius * 0.97, y: radius * 0.34 })
  return seats
}
