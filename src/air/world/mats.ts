// The terminal's palette. Made once, shared by every part of the concourse, and thrown away with
// the world so nothing is left on the graphics card.

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

export type AirMats = ReturnType<typeof makeMats>

/** A canvas-drawn texture, kept square and crisp. */
function painted(size: number, draw: (c: CanvasRenderingContext2D, n: number) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** The polished stone floor: big pale tiles with a darker inlay running down the walkway. */
function floorTexture() {
  const tex = painted(512, (c, n) => {
    c.fillStyle = '#d9d4cb'
    c.fillRect(0, 0, n, n)
    const tile = n / 4
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        c.fillStyle = (x + y) % 2 ? '#e4e0d8' : '#d2cdc3'
        c.fillRect(x * tile + 1, y * tile + 1, tile - 2, tile - 2)
        // A faint vein, so the stone is not flat.
        c.strokeStyle = 'rgba(150,145,136,0.35)'
        c.lineWidth = 1
        c.beginPath()
        c.moveTo(x * tile + tile * 0.1, y * tile + tile * 0.8)
        c.bezierCurveTo(x * tile + tile * 0.4, y * tile + tile * 0.3, x * tile + tile * 0.7, y * tile + tile * 0.9, x * tile + tile * 0.95, y * tile + tile * 0.2)
        c.stroke()
      }
    }
  })
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(14, 34)
  return tex
}

/** Carpet for the gate lounge. */
function carpetTexture() {
  const tex = painted(128, (c, n) => {
    c.fillStyle = '#1d3350'
    c.fillRect(0, 0, n, n)
    for (let i = 0; i < 900; i++) {
      c.fillStyle = ['#24406a', '#17283f', '#2b4f80'][i % 3]
      c.fillRect(Math.random() * n, Math.random() * n, 2, 2)
    }
  })
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(8, 8)
  return tex
}

export function makeMats() {
  const floor = floorTexture()
  const carpet = carpetTexture()
  const m = {
    floor: new THREE.MeshStandardMaterial({ map: floor, roughness: 0.22, metalness: 0.08 }),
    carpet: new THREE.MeshStandardMaterial({ map: carpet, roughness: 0.95 }),
    apron: new THREE.MeshStandardMaterial({ color: '#6f737a', roughness: 0.95 }),
    grass: new THREE.MeshStandardMaterial({ color: '#5d7245', roughness: 1 }),
    /** The roof and its ribs. */
    roof: new THREE.MeshStandardMaterial({ color: '#e8e9ec', roughness: 0.6, side: THREE.DoubleSide }),
    rib: new THREE.MeshStandardMaterial({ color: '#aab2bd', roughness: 0.35, metalness: 0.7 }),
    wall: new THREE.MeshStandardMaterial({ color: '#dcdde1', roughness: 0.8 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#cfe4f2', roughness: 0.06, metalness: 0, transmission: 0.82, thickness: 0.4, transparent: true, opacity: 0.5, side: THREE.DoubleSide }),
    steel: new THREE.MeshStandardMaterial({ color: '#99a1ad', roughness: 0.3, metalness: 0.85 }),
    dark: new THREE.MeshStandardMaterial({ color: '#23262d', roughness: 0.5, metalness: 0.2 }),
    /** Desk tops: a warm stone the counters are capped with. */
    stone: new THREE.MeshStandardMaterial({ color: '#2f3440', roughness: 0.25, metalness: 0.12 }),
    desk: new THREE.MeshStandardMaterial({ color: '#f2f3f5', roughness: 0.4 }),
    wood: new THREE.MeshStandardMaterial({ color: '#8a5a33', roughness: 0.7 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#15171b', roughness: 0.95 }),
    bag: new THREE.MeshStandardMaterial({ color: '#2b5f8a', roughness: 0.75 }),
    tray: new THREE.MeshStandardMaterial({ color: '#8d2f2f', roughness: 0.6 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#3f6b36', roughness: 0.9 }),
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
  const mats = useMemo(makeMats, [])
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
