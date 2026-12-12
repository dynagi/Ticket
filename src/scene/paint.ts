import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Gives a shape one colour, baked into its corners, so many parts can share one material. */
export function painted(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  g.deleteAttribute('uv')
  const c = new THREE.Color(color)
  const n = g.attributes.position.count
  const data = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(data, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(data, 3))
  return g
}
export const join = (parts: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  return g
}
type V3 = [number, number, number]
export const block = ([w, h, d]: V3, [x, y, z]: V3, color: THREE.ColorRepresentation) => painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color)

/** A block whose top is pinched in: car cabins and bus fronts. `nose` and `tail` are how far the top edge sits back at each end. */
export function cabin([w, h, d]: V3, [x, y, z]: V3, nose: number, tail: number, side: number, color: THREE.ColorRepresentation) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed()
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < 0) continue
    p.setZ(i, p.getZ(i) + (p.getZ(i) > 0 ? -nose : tail))
    p.setX(i, p.getX(i) * (1 - side))
  }
  g.computeVertexNormals()
  return painted(g.translate(x, y, z), color)
}
