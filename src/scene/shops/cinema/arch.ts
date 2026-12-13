import * as THREE from 'three'

/** Outline of a Mughal arch, from its right foot over the point to its left foot: upright sides that sweep in. */
export function archShape(half: number, spring: number, apex: number, n = 22) {
  const side = [new THREE.Vector2(half, 0), new THREE.Vector2(half, spring * 0.5)]
  const sweep = new THREE.QuadraticBezierCurve(new THREE.Vector2(half, spring), new THREE.Vector2(half * 0.98, apex * 0.84), new THREE.Vector2(0, apex))
  for (let i = 0; i <= n; i++) side.push(sweep.getPoint(i / n))
  return [...side, ...side.slice(0, -1).reverse().map((p) => new THREE.Vector2(-p.x, p.y))]
}
export const archTube = (half: number, spring: number, apex: number, thick: number) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archShape(half, spring, apex).map((p) => new THREE.Vector3(p.x, p.y, 0)), false, 'catmullrom', 0.02), 120, thick, 7)
