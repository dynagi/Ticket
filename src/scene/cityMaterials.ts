// Every material the modern city shares, and the ramp that lights them up at night.
// The ramp runs once per frame over this short list, never per mesh.

import * as THREE from 'three'
import { CATEGORIES, type CategoryId } from '../data/categories'
import { dayLive } from '../store/useDayNight'
import { BLADES, FACADES, HERITAGE_CELLS, makeBladeTexture, makeFacadeTextures, makeHallTextures, makeHeritageTextures, makeHologramTexture, makeLightPoolTexture, makeShopNameTexture, makeStorefrontTexture, makeTowerTextures, SHOP_NAMES, STOREFRONT_CELLS, TOWER_CELLS } from './cityTextures'

export const CYAN = '#3EE6D2'
export const SAFFRON = '#FFB547'
export const VIOLET = '#9B7BFF'

/**
 * Lays a window texture over instanced unit boxes in whole windows, whatever size the instance is.
 * Roofs sample a single dark texel so they stay plain and unlit.
 */
function fitWindows(material: THREE.MeshStandardMaterial, cells: { cols: number; rows: number; width: number; height: number }, round = false) {
  const f = (n: number) => n.toFixed(4)
  material.customProgramCacheKey = () => `windows-${f(cells.width)}-${f(cells.height)}-${round}`
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      #ifdef USE_INSTANCING
      {
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec2 at = vec2(0.004, 0.004);
        if (abs(normal.y) < 0.5) {
          float across = ${round ? 'size.x * 3.1416' : 'abs(normal.x) > 0.5 ? size.z : size.x'};
          vec2 seed = floor(fract(instanceMatrix[3].xz * vec2(0.137, 0.311)${round ? '' : ' + normal.xz * 0.27'}) * vec2(${f(cells.cols)}, ${f(cells.rows)}));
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

/** Shows one picture from a sheet per instance: the instance attribute `aCell` is its column, and its row counted from the top. */
function pickCell(material: THREE.Material, { cols, rows }: { cols: number; rows: number }) {
  material.customProgramCacheKey = () => `cell-${cols}-${rows}`
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      vMapUv = (vec2(aCell.x, ${(rows - 1).toFixed(1)} - aCell.y) + clamp(uv, 0.004, 0.996)) / vec2(${cols.toFixed(1)}, ${rows.toFixed(1)});
      #ifdef USE_EMISSIVEMAP
        vEmissiveMapUv = vMapUv;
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
  const fins = makeFacadeTextures('fins')
  const brick = makeFacadeTextures('brick')
  const homes = makeFacadeTextures('homes')
  const hall = makeHallTextures()
  const namesTex = makeShopNameTexture()
  const bladeTex = makeBladeTexture()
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
  const facade = (t: { map: THREE.Texture; lights: THREE.Texture }, cells: { cols: number; rows: number; width: number; height: number }, roughness: number, metalness = 0) => {
    const material = new THREE.MeshStandardMaterial({ map: t.map, emissive: '#ffffff', emissiveMap: t.lights, roughness, metalness })
    fitWindows(material, cells)
    return material
  }
  const round = new THREE.MeshStandardMaterial({ map: tower.map, emissive: '#ffffff', emissiveMap: tower.lights, roughness: 0.14, metalness: 0.6 })
  fitWindows(round, TOWER_CELLS, true)

  const storefront = new THREE.MeshStandardMaterial({ map: storefrontTex, emissive: '#ffffff', emissiveMap: storefrontTex, roughness: 0.25 })
  pickCell(storefront, STOREFRONT_CELLS)
  /** Lettering that glows after dark. */
  const lettering = (map: THREE.Texture, cells: { cols: number; rows: number }, day: number, night: number) => {
    const material = new THREE.MeshBasicMaterial({ map })
    pickCell(material, cells)
    ramps.push((g) => void material.color.setScalar(day + (night - day) * g))
    return material
  }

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
    fins: lit(facade(fins, FACADES.fins, 0.5, 0.1), 0, 1.1),
    brick: lit(facade(brick, FACADES.brick, 0.92), 0, 1.15),
    homes: lit(facade(homes, FACADES.homes, 0.9), 0, 1.05),
    round: lit(round, 0, 1.05),
    storefront: lit(storefront, 0.12, 0.75),
    shopName: lettering(namesTex, SHOP_NAMES, 0.95, 1.7),
    blade: lettering(bladeTex, BLADES, 0.9, 1.9),
    kerb: new THREE.MeshStandardMaterial({ color: '#c3c8d0', roughness: 0.9 }),
    zebra: new THREE.MeshStandardMaterial({ color: '#e9edf3', roughness: 0.8, emissive: '#aebfe0', emissiveIntensity: 0.16 }),
    promenade: new THREE.MeshStandardMaterial({ color: '#9a8f9a', roughness: 0.7 }),
    awning: new THREE.MeshStandardMaterial({ roughness: 0.85 }),
    tank: new THREE.MeshStandardMaterial({ color: '#7a5236', roughness: 0.95 }),
    white: new THREE.MeshStandardMaterial({ color: '#eef2f8', roughness: 0.4, metalness: 0.1 }),
    /** Curtain wall for the landmarks: clear blue by day, warm from inside at night. */
    hall: lit(new THREE.MeshStandardMaterial({ map: hall.map, roughness: 0.08, metalness: 0.55, emissive: '#ffffff', emissiveMap: hall.lights }), 0, 1.25),
    neonViolet: neon(VIOLET, 2.5),
    /** Streets hold the warm haze of their own lamps after dark, so the grid reads from the air. */
    asphalt: lit(new THREE.MeshStandardMaterial({ color: '#2f343d', roughness: 0.42, metalness: 0.15, emissive: '#c46a3a' }), 0, 0.085),
    paving: lit(new THREE.MeshStandardMaterial({ color: '#6c727c', roughness: 0.95, emissive: '#b0643e' }), 0, 0.07),
    /** Same dark grey without the glow: screen frames, signal heads, helipads. */
    black: new THREE.MeshStandardMaterial({ color: '#2a2e36', roughness: 0.5, metalness: 0.15 }),
    outskirts: new THREE.MeshStandardMaterial({ color: '#454b55', roughness: 1 }),
    concrete: new THREE.MeshStandardMaterial({ color: '#8d929b', roughness: 0.8 }),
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
      for (const t of [tower.map, tower.lights, heritage.map, heritage.lights, fins.map, fins.lights, brick.map, brick.lights, homes.map, homes.lights, hall.map, hall.lights, namesTex, bladeTex, storefrontTex, poolTex, holoTex]) t.dispose()
      const all = [...Object.values(shopNeon), ...Object.values(shopBeam)] as THREE.Material[]
      for (const v of Object.values(city)) if (v instanceof THREE.Material) all.push(v)
      all.forEach((m) => m.dispose())
    },
  }
}

export type CityMaterials = ReturnType<typeof createCityMaterials>['city']
