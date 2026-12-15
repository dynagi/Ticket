// The terminal's palette. Made once, shared by every part of the concourse, and thrown away with
// the world so nothing is left on the graphics card.

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

import { artImage, cover } from '../../scene/generatedArt'
import { useBudget } from './budget'

export type AirMats = ReturnType<typeof makeMats>

/**
 * A canvas-drawn texture, kept square and crisp. Given the id of a generated PNG in public/art,
 * that picture paints over the drawing as soon as it loads; until then, and with no art folder at
 * all, the drawing is what you see.
 */
function painted(size: number, draw: (c: CanvasRenderingContext2D, n: number) => void, art?: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  if (art && ctx)
    void artImage(art).then((img) => {
      if (!img) return
      ctx.clearRect(0, 0, size, size)
      cover(ctx, img, size, size)
      tex.needsUpdate = true
    })
  return tex
}

/** The polished stone floor: warm cream slabs, a dark inlay band and a hairline of brass. */
function floorTexture(scale: number) {
  const tex = painted(Math.max(128, Math.round(1024 * scale)), (c, n) => {
    c.fillStyle = '#e8e0d2'
    c.fillRect(0, 0, n, n)
    const tile = n / 4
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const warm = (x + y) % 2
        c.fillStyle = warm ? '#efe8dc' : '#ded5c6'
        c.fillRect(x * tile + 2, y * tile + 2, tile - 4, tile - 4)
        // Veining, drawn in two weights so the stone reads as stone up close.
        for (let v = 0; v < 3; v++) {
          c.strokeStyle = v ? 'rgba(150,138,120,0.22)' : 'rgba(110,98,84,0.4)'
          c.lineWidth = v ? 1 : 2
          c.beginPath()
          const oy = y * tile + tile * (0.2 + v * 0.3)
          c.moveTo(x * tile, oy)
          c.bezierCurveTo(x * tile + tile * 0.35, oy - tile * 0.22, x * tile + tile * 0.7, oy + tile * 0.26, x * tile + tile, oy - tile * 0.1)
          c.stroke()
        }
      }
    }
    // A dark inlay band with brass edging, running the length of the walkway.
    c.fillStyle = '#2c2a28'
    c.fillRect(n * 0.42, 0, n * 0.16, n)
    c.fillStyle = '#c8a24a'
    c.fillRect(n * 0.415, 0, n * 0.012, n)
    c.fillRect(n * 0.573, 0, n * 0.012, n)
    // A faint sheen, so the polish catches the light even where nothing is reflected.
    const sheen = c.createLinearGradient(0, 0, n, n)
    sheen.addColorStop(0, 'rgba(255,255,255,0.06)')
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)')
    sheen.addColorStop(1, 'rgba(255,255,255,0.05)')
    c.fillStyle = sheen
    c.fillRect(0, 0, n, n)
  }, 'terminal-floor')
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(7, 17)
  return tex
}

/** Carpet for the gate lounge: deep indigo with a woven art-deco fan in gold. */
function carpetTexture(scale: number) {
  const tex = painted(Math.max(64, Math.round(256 * scale)), (c, n) => {
    c.fillStyle = '#16263d'
    c.fillRect(0, 0, n, n)
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = ['#1d3350', '#122032', '#24406a'][i % 3]
      c.fillRect(Math.random() * n, Math.random() * n, 2, 2)
    }
    // Fans in the four corners and one in the middle, as a hotel carpet would have.
    c.strokeStyle = 'rgba(200,162,74,0.5)'
    c.lineWidth = 2
    for (const [cx, cy] of [[0, 0], [n, 0], [0, n], [n, n], [n / 2, n / 2]]) {
      for (let r = n * 0.1; r < n * 0.3; r += n * 0.05) {
        c.beginPath()
        c.arc(cx, cy, r, 0, Math.PI * 2)
        c.stroke()
      }
    }
  }, 'lounge-carpet')
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(6, 6)
  return tex
}

export function makeMats(scale = 1) {
  const floor = floorTexture(scale)
  const carpet = carpetTexture(scale)
  const m = {
    floor: new THREE.MeshStandardMaterial({ map: floor, roughness: 0.12, metalness: 0.25, envMapIntensity: 1.3 }),
    carpet: new THREE.MeshStandardMaterial({ map: carpet, roughness: 0.95 }),
    apron: new THREE.MeshStandardMaterial({ color: '#6f737a', roughness: 0.95 }),
    grass: new THREE.MeshStandardMaterial({ color: '#3f5533', roughness: 1 }),
    /** The land out to the horizon, well beyond the airfield fence. */
    ground: new THREE.MeshStandardMaterial({ color: '#23301f', roughness: 1 }),
    /** The roof and its ribs. */
    roof: new THREE.MeshStandardMaterial({ color: '#f1ece2', roughness: 0.55, side: THREE.DoubleSide }),
    rib: new THREE.MeshStandardMaterial({ color: '#b9a37a', roughness: 0.28, metalness: 0.85, envMapIntensity: 1.4 }),
    wall: new THREE.MeshStandardMaterial({ color: '#e4ddd0', roughness: 0.7 }),
    /** Brass: the trim on the counters, the rails and the light fittings. */
    brass: new THREE.MeshStandardMaterial({ color: '#c8a24a', roughness: 0.22, metalness: 1, envMapIntensity: 1.6 }),
    /** Warm light itself, for coves and rings that are meant to be looked at. */
    glow: new THREE.MeshStandardMaterial({ color: '#fff3d8', emissive: '#ffd79a', emissiveIntensity: 2.4, roughness: 0.5 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#dceaf4', roughness: 0.03, metalness: 0, transmission: 0.9, thickness: 0.3, transparent: true, opacity: 0.42, ior: 1.46, side: THREE.DoubleSide }),
    steel: new THREE.MeshStandardMaterial({ color: '#a7aeb9', roughness: 0.26, metalness: 0.9, envMapIntensity: 1.3 }),
    dark: new THREE.MeshStandardMaterial({ color: '#23262d', roughness: 0.5, metalness: 0.2 }),
    /** Desk tops: a warm stone the counters are capped with. */
    stone: new THREE.MeshStandardMaterial({ color: '#2b2f3a', roughness: 0.16, metalness: 0.3, envMapIntensity: 1.4 }),
    desk: new THREE.MeshStandardMaterial({ color: '#f2f3f5', roughness: 0.4 }),
    wood: new THREE.MeshStandardMaterial({ color: '#8a5a33', roughness: 0.7 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#15171b', roughness: 0.95 }),
    bag: new THREE.MeshStandardMaterial({ color: '#2b5f8a', roughness: 0.75 }),
    tray: new THREE.MeshStandardMaterial({ color: '#8d2f2f', roughness: 0.6 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#43743a', roughness: 0.85 }),
    soil: new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 1 }),
    seat: new THREE.MeshStandardMaterial({ color: '#2a3c5c', roughness: 0.7 }),
    /** Board faces: black with their own light, so they read at any hour. */
    board: new THREE.MeshStandardMaterial({ color: '#07090d', roughness: 0.4, emissive: '#0a0e16', emissiveIntensity: 1 }),
    skin: new THREE.MeshStandardMaterial({ color: '#c08a63', roughness: 0.85 }),
    cloth: new THREE.MeshStandardMaterial({ color: '#4b5a74', roughness: 0.95 }),
  }
  const textures = [floor, carpet]
  return { ...m, dispose() {
    Object.values(m).forEach((mat) => mat instanceof THREE.Material && mat.dispose())
    textures.forEach((t) => t.dispose())
  } }
}

export function useAirMats() {
  const { texture } = useBudget()
  const mats = useMemo(() => makeMats(texture), [texture])
  useEffect(() => () => mats.dispose(), [mats])
  return mats
}

/** A glowing sign face in one colour: used over every counter. */
export function signMat(color: string) {
  return new THREE.MeshStandardMaterial({ color: '#0b0d12', emissive: color, emissiveIntensity: 1.6, roughness: 0.4 })
}

/** Text drawn on a transparent plane, for counter names and board rows. */
export function textTexture(text: string, color = '#ffffff', font = '700 128px Sora, system-ui, sans-serif', pad = 24) {
  const measure = document.createElement('canvas').getContext('2d')
  if (!measure) return null
  measure.font = font
  const width = Math.ceil(measure.measureText(text).width) + pad * 2
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(2, width)
  canvas.height = 176
  const c = canvas.getContext('2d')
  if (!c) return null
  c.font = font
  c.fillStyle = color
  c.textBaseline = 'middle'
  c.fillText(text, pad, canvas.height / 2)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
