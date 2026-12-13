import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Only the shape matters to a hologram: everything but position and normal goes. */
export function shape(parts: THREE.BufferGeometry[]) {
  const bare = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
    return g
  })
  return mergeGeometries(bare).center()
}

/** A film reel: two faces with holes, round a drum. */
export function makeReel() {
  const face = new THREE.Shape().absarc(0, 0, 4.6, 0, Math.PI * 2, false)
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2
    face.holes.push(new THREE.Path().absarc(Math.cos(a) * 2.7, Math.sin(a) * 2.7, 1.15, 0, Math.PI * 2, true))
  }
  face.holes.push(new THREE.Path().absarc(0, 0, 0.55, 0, Math.PI * 2, true))
  const side = (z: number) => new THREE.ExtrudeGeometry(face, { depth: 0.25, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, z)
  return shape([side(-0.95), side(0.7), new THREE.CylinderGeometry(1.3, 1.3, 1.5, 24, 1, true).rotateX(Math.PI / 2)])
}
