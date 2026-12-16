import * as THREE from 'three'

/**
 * A padded box one unit on each side, as the reference's rbox(): a rounded square extruded with a
 * soft bevel, so cushions, seat backs, shells and armrests look stuffed rather than cut. `b` is
 * the bevel (padding), as a share of the unit; scale the mesh to size it.
 */
export function roundedBox(b: number) {
  const a = 0.5 - b * 0.9
  const r = a * 0.4
  const sh = new THREE.Shape()
  sh.moveTo(-a + r, -a)
  sh.lineTo(a - r, -a)
  sh.quadraticCurveTo(a, -a, a, -a + r)
  sh.lineTo(a, a - r)
  sh.quadraticCurveTo(a, a, a - r, a)
  sh.lineTo(-a + r, a)
  sh.quadraticCurveTo(-a, a, -a, a - r)
  sh.lineTo(-a, -a + r)
  sh.quadraticCurveTo(-a, -a, -a + r, -a)
  const g = new THREE.ExtrudeGeometry(sh, { depth: 1 - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.9, bevelSegments: 3, curveSegments: 5 })
  g.translate(0, 0, -(1 - 2 * b) / 2)
  g.computeVertexNormals()
  return g
}
