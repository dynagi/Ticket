import * as THREE from 'three'
import { useEffect, useLayoutEffect, type RefObject } from 'react'
import type { Vec3 } from '../data/categories'

// Shared geometries: built once, reused by every mesh that asks for the same shape.
const geoCache = new Map<string, THREE.BufferGeometry>()
function cached<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = geoCache.get(key) as T | undefined
  if (!g) {
    g = make()
    geoCache.set(key, g)
  }
  return g
}

/** Mughal / Rajput onion dome, base at y=0. */
export function onionGeo(r: number, h: number, segments = 24) {
  return cached(`onion:${r}:${h}:${segments}`, () => {
    const profile: [number, number][] = [
      [0, 0], [0.82, 0], [0.98, 0.12], [1.04, 0.3], [0.92, 0.5], [0.6, 0.7], [0.26, 0.85], [0.09, 0.95], [0, 1],
    ]
    return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x * r, y * h)), segments)
  })
}

/** Flat arched opening (rectangle with a semicircular top), base at y=0, facing +z. */
export function archGeo(w: number, h: number) {
  return cached(`arch:${w}:${h}`, () => {
    const r = w / 2
    const s = new THREE.Shape()
    s.moveTo(-r, 0)
    s.lineTo(-r, h - r)
    s.absarc(0, h - r, r, Math.PI, 0, true)
    s.lineTo(r, 0)
    s.lineTo(-r, 0)
    return new THREE.ShapeGeometry(s, 12)
  })
}

export function latheGeo(key: string, points: [number, number][], segments = 32) {
  return cached(`lathe:${key}`, () => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments))
}

const _e = new THREE.Euler()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()

export function mat4(position: Vec3, rotY = 0, scale: number | Vec3 = 1, rotX = 0, rotZ = 0): THREE.Matrix4 {
  _p.set(...position)
  _q.setFromEuler(_e.set(rotX, rotY, rotZ))
  if (typeof scale === 'number') _s.setScalar(scale)
  else _s.set(...scale)
  return new THREE.Matrix4().compose(_p, _q, _s)
}

/** Writes matrices (and optional colours) into an instanced mesh. */
export function fillInstances(mesh: THREE.InstancedMesh, matrices: THREE.Matrix4[], colors?: THREE.ColorRepresentation[]) {
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
  mesh.instanceMatrix.needsUpdate = true
  if (colors) {
    const c = new THREE.Color()
    colors.forEach((col, i) => mesh.setColorAt(i, c.set(col)))
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }
  mesh.computeBoundingSphere()
}

/** Deterministic random numbers so the city looks the same on every visit. */
export function seededRandom(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Turns on shadows for every opaque, lit mesh under ref. */
export function useCastShadows(ref: RefObject<THREE.Object3D | null>) {
  useLayoutEffect(() => {
    ref.current?.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || mesh.userData.noShadow) return
      const material = mesh.material as THREE.Material
      if (material.transparent || material.type === 'MeshBasicMaterial' || material.type === 'ShaderMaterial') return
      mesh.castShadow = true
      mesh.receiveShadow = true
    })
  }, [ref])
}

/** Disposes materials/geometries/textures created in useMemo when the component unmounts. */
export function useDisposeOnUnmount(record: Record<string, { dispose?: () => void } | null | undefined>) {
  // Keyed on the values, so an inline object literal doesn't dispose everything on each render.
  const values = Object.values(record)
  useEffect(
    () => () => values.forEach((r) => r?.dispose?.()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    values,
  )
}
