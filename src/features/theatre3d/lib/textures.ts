import * as THREE from 'three'

/** A texture painted on a canvas, in sRGB, optionally repeating. */
export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, repeat?: [number, number], anisotropy = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  if (g) draw(g, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = anisotropy
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(repeat[0], repeat[1])
  }
  return t
}

/** Frees every geometry, material and texture under an object. */
export function disposeTree(root: THREE.Object3D) {
  const seen = new Set<object>()
  const free = (o: { dispose: () => void } | null | undefined) => {
    if (o && !seen.has(o)) {
      seen.add(o)
      o.dispose()
    }
  }
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.geometry) free(m.geometry)
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) free(v)
      if (mat instanceof THREE.ShaderMaterial) for (const u of Object.values(mat.uniforms)) if (u.value instanceof THREE.Texture) free(u.value)
      free(mat)
    }
  })
}
