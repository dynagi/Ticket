import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { createCityMaterials, type CityMaterials } from './cityMaterials'

export interface Materials {
  sandstone: THREE.MeshStandardMaterial
  sandstoneWide: THREE.MeshStandardMaterial
  carved: THREE.MeshStandardMaterial
  carvedDouble: THREE.MeshStandardMaterial
  marble: THREE.MeshStandardMaterial
  gold: THREE.MeshStandardMaterial
  wood: THREE.MeshStandardMaterial
  iron: THREE.MeshStandardMaterial
  floor: THREE.MeshStandardMaterial
  path: THREE.MeshStandardMaterial
  shade: THREE.MeshStandardMaterial
  windowGlow: THREE.MeshBasicMaterial
}

/** Interior and stonework materials, plus `city` (the day/night ones) and the ramp that drives them. */
export interface AllMaterials extends Materials {
  city: CityMaterials
  updateGlow: (time: number) => void
}

const MaterialsContext = createContext<AllMaterials | null>(null)

// CC0 textures from Poly Haven (polyhaven.com), 1k JPG.
const TEXTURES = [
  '/textures/sandstone_blocks_08_diff.jpg',
  '/textures/sandstone_blocks_08_nor_gl.jpg',
  '/textures/red_sandstone_pavement_diff.jpg',
  '/textures/red_sandstone_pavement_nor_gl.jpg',
]

export function MaterialsProvider({ children }: { children: ReactNode }) {
  const [stoneDiff, stoneNor, floorDiff, floorNor] = useTexture(TEXTURES)

  const materials = useMemo<Materials>(() => {
    const tex = (t: THREE.Texture, srgb: boolean, rx: number, ry: number) => {
      const c = t.clone()
      c.wrapS = c.wrapT = THREE.RepeatWrapping
      c.repeat.set(rx, ry)
      c.anisotropy = 8
      if (srgb) c.colorSpace = THREE.SRGBColorSpace
      c.needsUpdate = true
      return c
    }
    const stone = (rx: number, ry: number, color: string) =>
      new THREE.MeshStandardMaterial({
        map: tex(stoneDiff, true, rx, ry),
        normalMap: tex(stoneNor, false, rx, ry),
        normalScale: new THREE.Vector2(0.9, 0.9),
        color,
        roughness: 0.92,
      })

    return {
      sandstone: stone(1.5, 1.5, '#f6c99a'),
      sandstoneWide: stone(10, 2.5, '#f0bf8e'),
      carved: new THREE.MeshStandardMaterial({ color: '#e9b582', roughness: 0.85 }),
      carvedDouble: new THREE.MeshStandardMaterial({ color: '#e3ad79', roughness: 0.85, side: THREE.DoubleSide }),
      marble: new THREE.MeshStandardMaterial({ color: '#f6eadb', roughness: 0.35 }),
      gold: new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 0.85, roughness: 0.3 }),
      wood: new THREE.MeshStandardMaterial({ color: '#5a321b', roughness: 0.8 }),
      iron: new THREE.MeshStandardMaterial({ color: '#2b2420', metalness: 0.6, roughness: 0.5 }),
      floor: new THREE.MeshStandardMaterial({
        map: tex(floorDiff, true, 11, 11),
        normalMap: tex(floorNor, false, 11, 11),
        // The scan is dark; lift it past 1.0 so the plaza reads as sunlit sandstone.
        color: new THREE.Color(1.75, 1.42, 1.12),
        roughness: 0.95,
      }),
      path: new THREE.MeshStandardMaterial({ color: '#dcb387', roughness: 0.9 }),
      shade: new THREE.MeshStandardMaterial({ color: '#24120a', roughness: 1 }),
      windowGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.75, 0.3), toneMapped: false }),
    }
  }, [stoneDiff, stoneNor, floorDiff, floorNor])

  useEffect(
    () => () => {
      Object.values(materials).forEach((m: THREE.Material & { map?: THREE.Texture | null; normalMap?: THREE.Texture | null }) => {
        m.map?.dispose()
        m.normalMap?.dispose()
        m.dispose()
      })
    },
    [materials],
  )

  const city = useMemo(() => createCityMaterials(), [])
  useEffect(() => () => city.dispose(), [city])
  const all = useMemo<AllMaterials>(() => ({ ...materials, city: city.city, updateGlow: city.updateGlow }), [materials, city])

  return <MaterialsContext.Provider value={all}>{children}</MaterialsContext.Provider>
}

export function useMats(): AllMaterials {
  const m = useContext(MaterialsContext)
  if (!m) throw new Error('useMats must be used inside <MaterialsProvider>')
  return m
}
