// Every material the modern city shares, and the ramp that lights them up at night.
// The ramp runs once per frame over this short list, never per mesh.

import * as THREE from 'three'
import { CATEGORIES, type CategoryId } from '../data/categories'
import { dayLive } from '../store/useDayNight'
import { detailGround } from './groundShader'
import { fitWindows, type Cells, type Pane } from './facadeShader'
import { BLADES, FACADES, HERITAGE_CELLS, makeBladeTexture, makeFacadeTextures, makeHallTextures, makeHeritageTextures, makeHologramTexture, makeLightPoolTexture, makeShopNameTexture, makeStorefrontTexture, makeTowerTextures, SHOP_NAMES, STOREFRONT_CELLS, TOWER_CELLS } from './cityTextures'

export const CYAN = '#3EE6D2'
export const SAFFRON = '#FFB547'
export const VIOLET = '#9B7BFF'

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
  const pane: Record<'tower' | 'heritage' | 'fins' | 'brick' | 'homes', Pane> = {
    tower: { u: [0.0625, 0.9375], v: [0.203, 0.797], recess: 0.12, bars: 0 },
    heritage: { u: [0.32, 0.68], v: [0.203, 0.8125], arch: true, recess: 0.42, bars: 1 },
    fins: { u: [0.3125, 0.854], v: [0.1, 0.925], recess: 0.35, bars: 0 },
    brick: { u: [0.25, 0.75], v: [0.225, 0.825], recess: 0.3, bars: 1 },
    homes: { u: [0.125, 0.875], v: [0.275, 0.85], recess: 0.34, bars: 2 },
  }
  fitWindows(glass, TOWER_CELLS, pane.tower)
  const stone = new THREE.MeshStandardMaterial({
    map: heritage.map,
    emissive: '#ffffff',
    emissiveMap: heritage.lights,
    roughness: 0.9,
  })
  fitWindows(stone, HERITAGE_CELLS, pane.heritage)
  const facade = (t: { map: THREE.Texture; lights: THREE.Texture }, cells: Cells, glazing: Pane, roughness: number, metalness = 0) => {
    const material = new THREE.MeshStandardMaterial({ map: t.map, emissive: '#ffffff', emissiveMap: t.lights, roughness, metalness })
    fitWindows(material, cells, glazing)
    return material
  }
  const round = new THREE.MeshStandardMaterial({ map: tower.map, emissive: '#ffffff', emissiveMap: tower.lights, roughness: 0.14, metalness: 0.6 })
  fitWindows(round, TOWER_CELLS, pane.tower, true)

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

  /** Lane lines carry pulses of light along the road, as if they were feeding the cars. */
  const flowing = (material: THREE.MeshBasicMaterial) => {
    const time = { value: 0 }
    ramps.push((_, t) => void (time.value = t))
    material.customProgramCacheKey = () => 'flowing'
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = time
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlow;').replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 flowAt = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          flowAt = instanceMatrix * flowAt;
        #endif
        vFlow = (modelMatrix * flowAt).xz;`,
      )
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFlow;\nuniform float uTime;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.62 + 1.9 * pow(fract((vFlow.x + vFlow.y) / 26.0 - uTime * 0.55), 5.0);')
    }
    return material
  }

  const city = {
    glass: lit(glass, 0.0, 1.05),
    stone: lit(stone, 0.0, 1.3),
    fins: lit(facade(fins, FACADES.fins, pane.fins, 0.5, 0.1), 0, 1.1),
    brick: lit(facade(brick, FACADES.brick, pane.brick, 0.92), 0, 1.15),
    homes: lit(facade(homes, FACADES.homes, pane.homes, 0.9), 0, 1.05),
    round: lit(round, 0, 1.05),
    storefront: lit(storefront, 0.12, 0.75),
    shopName: lettering(namesTex, SHOP_NAMES, 0.95, 1.7),
    blade: lettering(bladeTex, BLADES, 0.9, 1.9),
    kerb: new THREE.MeshStandardMaterial({ color: '#c3c8d0', roughness: 0.9 }),
    zebra: new THREE.MeshStandardMaterial({ color: '#e9edf3', roughness: 0.8, emissive: '#aebfe0', emissiveIntensity: 0.16 }),
    promenade: detailGround(new THREE.MeshStandardMaterial({ color: '#a89a98' }), 'promenade'),
    awning: new THREE.MeshStandardMaterial({ roughness: 0.85 }),
    tank: new THREE.MeshStandardMaterial({ color: '#7a5236', roughness: 0.95 }),
    white: new THREE.MeshStandardMaterial({ color: '#eef2f8', roughness: 0.4, metalness: 0.1 }),
    /** Curtain wall for the landmarks: clear blue by day, warm from inside at night. */
    hall: lit(new THREE.MeshStandardMaterial({ map: hall.map, roughness: 0.08, metalness: 0.55, emissive: '#ffffff', emissiveMap: hall.lights }), 0, 1.25),
    neonViolet: neon(VIOLET, 2.5),
    /** Streets hold the warm haze of their own lamps after dark, so the grid reads from the air. */
    asphalt: lit(detailGround(new THREE.MeshStandardMaterial({ color: '#3a3c42', metalness: 0.1, emissive: '#8c6a6e' }), 'asphalt'), 0, 0.06),
    paving: lit(detailGround(new THREE.MeshStandardMaterial({ color: '#8b8780', emissive: '#b0643e' }), 'paving'), 0, 0.06),
    /** Same dark grey without the glow: screen frames, signal heads, helipads. */
    black: new THREE.MeshStandardMaterial({ color: '#2a2e36', roughness: 0.5, metalness: 0.15 }),
    outskirts: detailGround(new THREE.MeshStandardMaterial({ color: '#55574f' }), 'outskirts'),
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
    laneEdge: flowing(neon(CYAN, 1.25, 0.5)),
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
