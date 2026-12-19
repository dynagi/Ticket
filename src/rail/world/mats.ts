// The station's palette: buff sandstone banded with blue-grey basalt, white limestone trim, the
// Minton tiles of the booking hall floor, its blue vault with gold stars, stained glass, and the
// iron and concrete of the platforms. Made once and thrown away with the world.
//
// The brass, glass, steel and the traveller's own materials come from the airport's set, so the two
// journeys share one figure and one finish.

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useBudget } from '../../air/world/budget'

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

/** Encaustic tiles: a star in a square, terracotta, cream, black and a little blue. */
function tileTexture(scale: number) {
  const tex = painted(Math.max(128, Math.round(512 * scale)), (c, n) => {
    const t = n / 4
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const ox = x * t
        const oy = y * t
        c.fillStyle = (x + y) % 2 ? '#a5492c' : '#e8dcc2'
        c.fillRect(ox, oy, t, t)
        // A diamond, and a four-pointed star inside it.
        c.fillStyle = (x + y) % 2 ? '#e8dcc2' : '#2a2522'
        c.beginPath()
        c.moveTo(ox + t / 2, oy + t * 0.12)
        c.lineTo(ox + t * 0.88, oy + t / 2)
        c.lineTo(ox + t / 2, oy + t * 0.88)
        c.lineTo(ox + t * 0.12, oy + t / 2)
        c.fill()
        c.fillStyle = '#2f4f7a'
        c.beginPath()
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2
          const r = k % 2 ? t * 0.1 : t * 0.26
          c.lineTo(ox + t / 2 + Math.cos(a) * r, oy + t / 2 + Math.sin(a) * r)
        }
        c.fill()
      }
    }
    c.strokeStyle = 'rgba(40,30,25,0.55)'
    c.lineWidth = 2
    for (let i = 0; i <= 4; i++) {
      c.beginPath(); c.moveTo(i * t, 0); c.lineTo(i * t, n); c.stroke()
      c.beginPath(); c.moveTo(0, i * t); c.lineTo(n, i * t); c.stroke()
    }
  })
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(14, 13)
  return tex
}

/** The vault of the Star Chamber: deep blue, with gilt stars. */
function starTexture(scale: number) {
  const tex = painted(Math.max(128, Math.round(512 * scale)), (c, n) => {
    const g = c.createLinearGradient(0, 0, 0, n)
    g.addColorStop(0, '#1c2f63')
    g.addColorStop(1, '#14234c')
    c.fillStyle = g
    c.fillRect(0, 0, n, n)
    const star = (x: number, y: number, r: number) => {
      c.beginPath()
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2 - Math.PI / 2
        const rr = k % 2 ? r * 0.42 : r
        c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
      }
      c.fill()
    }
    c.fillStyle = '#e8c66a'
    const step = n / 6
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) star(x * step + (y % 2 ? step / 2 : 0) + step / 4, y * step + step / 2, n * 0.03)
  })
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(4, 3)
  return tex
}

/** Stained glass: leaded diamonds in ruby, cobalt, amber and green. */
function glassTexture(scale: number) {
  const tex = painted(Math.max(64, Math.round(256 * scale)), (c, n) => {
    const colours = ['#b3243a', '#2a4fb0', '#e0a43a', '#2f8a5a', '#7a3fa0', '#e8d9a8']
    const d = n / 6
    for (let y = -1; y < 7; y++) {
      for (let x = -1; x < 7; x++) {
        c.fillStyle = colours[(x * 3 + y * 5 + 60) % colours.length]
        c.beginPath()
        const cx = x * d + (y % 2 ? d / 2 : 0)
        const cy = y * d
        c.moveTo(cx, cy - d * 0.6)
        c.lineTo(cx + d / 2, cy)
        c.lineTo(cx, cy + d * 0.6)
        c.lineTo(cx - d / 2, cy)
        c.fill()
        c.strokeStyle = '#1a1410'
        c.lineWidth = 3
        c.stroke()
      }
    }
  })
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** Platform concrete, with the slabs and a little wear. */
function concreteTexture(scale: number) {
  const tex = painted(Math.max(64, Math.round(256 * scale)), (c, n) => {
    c.fillStyle = '#9c978e'
    c.fillRect(0, 0, n, n)
    for (let i = 0; i < 900; i++) {
      c.fillStyle = i % 2 ? 'rgba(60,55,50,0.12)' : 'rgba(255,255,255,0.08)'
      c.fillRect(Math.random() * n, Math.random() * n, 2, 2)
    }
    c.strokeStyle = 'rgba(50,46,42,0.5)'
    c.lineWidth = 2
    for (let i = 0; i <= 2; i++) {
      c.beginPath(); c.moveTo(0, (i * n) / 2); c.lineTo(n, (i * n) / 2); c.stroke()
      c.beginPath(); c.moveTo((i * n) / 2, 0); c.lineTo((i * n) / 2, n); c.stroke()
    }
  })
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2, 120)
  return tex
}

/** A sleeper every 65 cm, on grey ballast. */
function trackTexture(scale: number) {
  const tex = painted(Math.max(64, Math.round(128 * scale)), (c, n) => {
    c.fillStyle = '#4a4744'
    c.fillRect(0, 0, n, n)
    for (let i = 0; i < 500; i++) {
      c.fillStyle = ['#5a5652', '#3c3936', '#6a655f'][i % 3]
      c.fillRect(Math.random() * n, Math.random() * n, 3, 3)
    }
    c.fillStyle = '#6b6259'
    c.fillRect(n * 0.08, n * 0.3, n * 0.84, n * 0.4)
  })
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1, 800)
  return tex
}

export function makeRailMats(scale = 1) {
  const tiles = tileTexture(scale)
  const stars = starTexture(scale)
  const stained = glassTexture(scale)
  const concrete = concreteTexture(scale)
  const track = trackTexture(scale)
  const m = {
    sandstone: new THREE.MeshStandardMaterial({ color: '#d6b689', roughness: 0.85 }),
    basalt: new THREE.MeshStandardMaterial({ color: '#5f666d', roughness: 0.8 }),
    limestone: new THREE.MeshStandardMaterial({ color: '#efe6d3', roughness: 0.7 }),
    dome: new THREE.MeshStandardMaterial({ color: '#8f9188', roughness: 0.6, metalness: 0.15, flatShading: true }),
    rib: new THREE.MeshStandardMaterial({ color: '#d9cdb4', roughness: 0.6 }),
    roofTile: new THREE.MeshStandardMaterial({ color: '#8a4a33', roughness: 0.85, flatShading: true }),
    /** Façade windows, lit from inside at dusk. */
    lit: new THREE.MeshStandardMaterial({ color: '#3a2a1a', emissive: '#ffbf6b', emissiveIntensity: 1.1, roughness: 0.5 }),
    unlit: new THREE.MeshStandardMaterial({ color: '#1d2530', roughness: 0.3, metalness: 0.3 }),
    teak: new THREE.MeshStandardMaterial({ color: '#5a3318', roughness: 0.55 }),
    granite: new THREE.MeshStandardMaterial({ color: '#6b3f3a', roughness: 0.25, metalness: 0.15 }),
    plaster: new THREE.MeshStandardMaterial({ color: '#efe3c8', roughness: 0.85 }),
    tiles: new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.35, metalness: 0.05 }),
    vault: new THREE.MeshStandardMaterial({ map: stars, roughness: 0.7, side: THREE.BackSide, emissive: '#0b1430', emissiveIntensity: 0.6 }),
    stained: new THREE.MeshStandardMaterial({ map: stained, emissiveMap: stained, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.4, side: THREE.DoubleSide }),
    concourse: new THREE.MeshStandardMaterial({ color: '#8c8780', roughness: 0.45, metalness: 0.1 }),
    concrete: new THREE.MeshStandardMaterial({ map: concrete, roughness: 0.92 }),
    edge: new THREE.MeshStandardMaterial({ color: '#e2bd2a', roughness: 0.7 }),
    ballast: new THREE.MeshStandardMaterial({ map: track, roughness: 1 }),
    rail: new THREE.MeshStandardMaterial({ color: '#b8bcc0', roughness: 0.3, metalness: 0.9 }),
    iron: new THREE.MeshStandardMaterial({ color: '#2f4a44', roughness: 0.6, metalness: 0.4 }),
    canopy: new THREE.MeshStandardMaterial({ color: '#5d6466', roughness: 0.7, metalness: 0.3, side: THREE.DoubleSide }),
    road: new THREE.MeshStandardMaterial({ color: '#2f3135', roughness: 0.95 }),
    lawn: new THREE.MeshStandardMaterial({ color: '#3f5a35', roughness: 1 }),
    /** The lion and the tiger on the gate piers. */
    beast: new THREE.MeshStandardMaterial({ color: '#b9a582', roughness: 0.7 }),
    /** LED board faces: black, with their own light. */
    led: new THREE.MeshStandardMaterial({ color: '#06070a', roughness: 0.35, emissive: '#0d0a05', emissiveIntensity: 1 }),
    amber: new THREE.MeshStandardMaterial({ color: '#2a1600', emissive: '#ff9a1f', emissiveIntensity: 2.2, roughness: 0.5 }),
    /** The tricolour the station is lit in on its great days. */
    saffron: new THREE.MeshStandardMaterial({ color: '#ff9933', emissive: '#ff8a1f', emissiveIntensity: 0.8 }),
    green: new THREE.MeshStandardMaterial({ color: '#138808', emissive: '#138808', emissiveIntensity: 0.6 }),
    white: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.5 }),
    kettle: new THREE.MeshStandardMaterial({ color: '#c9ccd0', roughness: 0.2, metalness: 1 }),
    chai: new THREE.MeshStandardMaterial({ color: '#b07a45', roughness: 0.3 }),
    bun: new THREE.MeshStandardMaterial({ color: '#d79a4a', roughness: 0.8 }),
    leafPlate: new THREE.MeshStandardMaterial({ color: '#4f7a33', roughness: 0.8 }),
    cloth: new THREE.MeshStandardMaterial({ color: '#c23b2b', roughness: 0.9 }),
  }
  const textures = [tiles, stars, stained, concrete, track]
  return {
    ...m,
    dispose() {
      Object.values(m).forEach((mat) => mat.dispose())
      textures.forEach((t) => t.dispose())
    },
  }
}

export type RailMats = ReturnType<typeof makeRailMats>

export function useRailMats() {
  const { texture } = useBudget()
  const mats = useMemo(() => makeRailMats(texture), [texture])
  useEffect(() => () => mats.dispose(), [mats])
  return mats
}

/** A pointed Gothic arch, `w` wide and `h` to its point, standing on y = 0. */
export function gothicArch(w: number, h: number) {
  const r = w * 0.8
  const spring = h - Math.sqrt(r * r - (r - w / 2) ** 2)
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(-w / 2, spring)
  // Two arcs from centres inside the opposite jamb, meeting in a point at the top.
  s.absarc(-w / 2 + r, spring, r, Math.PI, Math.PI - Math.acos((r - w / 2) / r) + 0, true)
  s.absarc(w / 2 - r, spring, r, Math.acos((r - w / 2) / r), 0, true)
  s.lineTo(w / 2, 0)
  s.lineTo(-w / 2, 0)
  return new THREE.ShapeGeometry(s, 10)
}
