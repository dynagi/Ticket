// Every material the modern city shares, and the ramp that lights them up at night.
// The ramp runs once per frame over this short list, never per mesh.

import * as THREE from 'three'
import { CATEGORIES, type CategoryId } from '../data/categories'
import { dayLive } from '../store/useDayNight'
import { HERITAGE_CELLS, makeHeritageTextures, makeHologramTexture, makeLightPoolTexture, makeStorefrontTexture, makeTowerTextures, STOREFRONT_CELLS, TOWER_CELLS } from './cityTextures'

export const CYAN = '#3EE6D2'
export const SAFFRON = '#FFB547'

/**
 * Lays a window texture over instanced unit boxes in whole windows, whatever size the instance is.
 * Roofs sample a single dark texel so they stay plain and unlit.
 */
function fitWindows(material: THREE.MeshStandardMaterial, cells: { cols: number; rows: number; width: number; height: number }) {
  const f = (n: number) => n.toFixed(4)
  material.customProgramCacheKey = () => `windows-${f(cells.width)}-${f(cells.height)}`
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      #ifdef USE_INSTANCING
      {
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec2 at = vec2(0.004, 0.004);
        if (abs(normal.y) < 0.5) {
          float across = abs(normal.x) > 0.5 ? size.z : size.x;
          vec2 seed = floor(fract(instanceMatrix[3].xz * vec2(0.137, 0.311) + normal.xz * 0.27) * vec2(${f(cells.cols)}, ${f(cells.rows)}));
          vec2 count = vec2(max(1.0, floor(across / ${f(cells.width)} + 0.5)), size.y / ${f(cells.height)});
          at = (uv * count + seed) / vec2(${f(cells.cols)}, ${f(cells.rows)});
        }
        vMapUv = at;
        vEmissiveMapUv = at;
      }
      #endif`,
    )
  }
}

/** Shows one shop from the storefront sheet per instance, chosen by where the building stands. */
function pickStorefront(material: THREE.MeshStandardMaterial) {
  const { cols, rows } = STOREFRONT_CELLS
  material.customProgramCacheKey = () => 'storefronts'
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      #ifdef USE_INSTANCING
      {
        float n = floor(fract(sin(dot(floor(instanceMatrix[3].xz), vec2(12.9898, 78.233))) * 43758.5453) * ${(cols * rows).toFixed(1)});
        vec2 cell = vec2(mod(n, ${cols.toFixed(1)}), floor(n / ${cols.toFixed(1)}));
        vMapUv = (cell + clamp(uv, 0.004, 0.996)) / vec2(${cols.toFixed(1)}, ${rows.toFixed(1)});
        vEmissiveMapUv = vMapUv;
      }
      #endif`,
    )
  }
}

/** Light beam: bright at the foot, fading to nothing at the top and at its edges. */
function makeBeamMaterial(color: string) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uStrength: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      varying float vFacing;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vFacing = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uStrength;
      varying vec2 vUv;
      varying float vFacing;
      void main() {
        // Clamped: antialiased edges can land just outside 0–1, and pow() of a negative is undefined.
        float fade = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.8) * smoothstep(0.0, 0.8, vFacing);
        // Added to the picture as is. Converting to screen colours here would wash the beam out on
        // phones and tablets, which draw straight to the screen.
        gl_FragColor = vec4(uColor * uStrength * fade, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
}

export function createCityMaterials() {
  const tower = makeTowerTextures()
  const heritage = makeHeritageTextures()
  const storefrontTex = makeStorefrontTexture()
  const poolTex = makeLightPoolTexture()
  const holoTex = makeHologramTexture()

  const ramps: ((glow: number, time: number) => void)[] = []

  /** Surface whose emissive texture comes on at night. */
  const lit = (material: THREE.MeshStandardMaterial, day: number, night: number) => {
    ramps.push((g) => {
      material.emissiveIntensity = day + (night - day) * g
    })
    return material
  }
  /** Neon tube or lamp: a plain tinted strip by day, bright enough to bloom at night. */
  const neon = (color: string, night: number, day = 0.55) => {
    const material = new THREE.MeshBasicMaterial()
    const off = new THREE.Color(color).multiplyScalar(day)
    const on = new THREE.Color(color).multiplyScalar(night)
    ramps.push((g) => {
      material.color.lerpColors(off, on, g)
    })
    return material
  }
  const additive = (map: THREE.Texture, color: string, day: number, night: number) => {
    const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    const base = new THREE.Color(color)
    ramps.push((g) => {
      material.color.copy(base).multiplyScalar(day + (night - day) * g)
    })
    return material
  }

  const glass = new THREE.MeshStandardMaterial({
    map: tower.map,
    emissive: '#ffffff',
    emissiveMap: tower.lights,
    roughness: 0.16,
    metalness: 0.55,
  })
  fitWindows(glass, TOWER_CELLS)
  const stone = new THREE.MeshStandardMaterial({
    map: heritage.map,
    emissive: '#ffffff',
    emissiveMap: heritage.lights,
    roughness: 0.9,
  })
  fitWindows(stone, HERITAGE_CELLS)

  const storefront = new THREE.MeshStandardMaterial({ map: storefrontTex, emissive: '#ffffff', emissiveMap: storefrontTex, roughness: 0.25 })
  pickStorefront(storefront)

  const shopNeon = {} as Record<CategoryId, THREE.MeshBasicMaterial>
  const shopBeam = {} as Record<CategoryId, THREE.ShaderMaterial>
  for (const c of CATEGORIES) {
    shopNeon[c.id] = neon(c.glow, 2.6, 0.8)
    const beam = makeBeamMaterial(c.glow)
    shopBeam[c.id] = beam
    ramps.push((g) => {
      beam.uniforms.uStrength.value = 0.05 + g * 0.6
    })
  }
  const column = makeBeamMaterial(CYAN)
  ramps.push((g, t) => {
    column.uniforms.uStrength.value = (0.08 + g * 0.42) * (0.93 + 0.07 * Math.sin(t * 1.7))
  })

  const aviation = new THREE.MeshBasicMaterial()
  ramps.push((g, t) => {
    // Slow red pulse, like real aircraft warning lights.
    const pulse = Math.max(0, Math.sin(t * 2.2)) ** 3
    aviation.color.setRGB(0.35 + g * (0.5 + pulse * 5), 0.03 + g * pulse * 0.12, 0.03 + g * pulse * 0.1)
  })

  const city = {
    glass: lit(glass, 0.0, 1.05),
    stone: lit(stone, 0.0, 1.3),
    storefront: lit(storefront, 0.12, 0.5),
    asphalt: new THREE.MeshStandardMaterial({ color: '#3a4049', roughness: 0.78 }),
    paving: new THREE.MeshStandardMaterial({ color: '#6c727c', roughness: 0.95 }),
    outskirts: new THREE.MeshStandardMaterial({ color: '#454b55', roughness: 1 }),
    concrete: new THREE.MeshStandardMaterial({ color: '#a2a8b1', roughness: 0.8 }),
    steel: new THREE.MeshStandardMaterial({ color: '#8a94a3', roughness: 0.35, metalness: 0.75 }),
    track: new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.6, side: THREE.DoubleSide }),
    /** Dark blue panels on the sandstone roofs. */
    solar: new THREE.MeshStandardMaterial({ color: '#1d3a6b', roughness: 0.18, metalness: 0.6 }),
    terrace: new THREE.MeshStandardMaterial({ color: '#b98d68', roughness: 1 }),
    garden: new THREE.MeshStandardMaterial({ color: '#4f7d45', roughness: 1 }),
    pod: new THREE.MeshStandardMaterial({ color: '#eef3f8', roughness: 0.2, metalness: 0.3 }),
    /** Arched windows on the palace, gates and shop fronts. */
    window: neon('#ffb866', 1.5, 0.22),
    neonCyan: neon(CYAN, 2.3),
    neonSaffron: neon(SAFFRON, 2.3),
    laneEdge: neon(CYAN, 1.25, 0.5),
    laneDash: neon(SAFFRON, 1.5, 0.9),
    lamp: neon('#ffe2b0', 3.2, 0.75),
    podGlass: neon('#9fe8ff', 1.7, 0.22),
    lightPool: additive(poolTex, '#ffb765', 0, 0.34),
    /** White strip tinted per instance (shop signs). */
    sign: neon('#ffffff', 1.9, 0.75),
    hologram: additive(holoTex, '#ffffff', 0.55, 1.6),
    aviation,
    column,
    shopNeon,
    shopBeam,
  }

  return {
    city,
    updateGlow(time: number) {
      for (const ramp of ramps) ramp(dayLive.glow, time)
    },
    dispose() {
      for (const t of [tower.map, tower.lights, heritage.map, heritage.lights, storefrontTex, poolTex, holoTex]) t.dispose()
      const all = [...Object.values(shopNeon), ...Object.values(shopBeam)] as THREE.Material[]
      for (const v of Object.values(city)) if (v instanceof THREE.Material) all.push(v)
      all.forEach((m) => m.dispose())
    },
  }
}

export type CityMaterials = ReturnType<typeof createCityMaterials>['city']
