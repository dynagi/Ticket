// Textures for the modern city, drawn once on canvases: lit windows, storefronts, light pools
// and the AURA hologram. One shared texture per building type replaces thousands of window meshes.

import * as THREE from 'three'
import { seededRandom } from './utils'

function canvas(w: number, h: number) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return { el, ctx: el.getContext('2d')! }
}

function texture(el: HTMLCanvasElement, repeat = true) {
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

/** Glass towers: 8 windows by 16 floors. `map` is the glass, `lights` is which rooms are lit at night. */
export const TOWER_CELLS = { cols: 8, rows: 16, width: 2.6, height: 3.3 }
export function makeTowerTextures() {
  const rand = seededRandom(101)
  const { cols, rows } = TOWER_CELLS
  const cw = 64
  const ch = 64
  const glass = canvas(cols * cw, rows * ch)
  const lights = canvas(cols * cw, rows * ch)
  glass.ctx.fillStyle = '#8d99a8'
  glass.ctx.fillRect(0, 0, glass.el.width, glass.el.height)
  lights.ctx.fillStyle = '#000'
  lights.ctx.fillRect(0, 0, lights.el.width, lights.el.height)
  const rooms = ['#ffd9a0', '#ffc67a', '#ffe9c9', '#bfe9ff', '#8fd8f0']
  for (let r = 0; r < rows; r++) {
    // Whole floors tend to be lit or dark together, like real offices.
    const busy = rand() < 0.3 ? 0.85 : rand() < 0.3 ? 0.08 : 0.4
    for (let c = 0; c < cols; c++) {
      const x = c * cw + 5
      const y = r * ch + 9
      const w = cw - 10
      const h = ch - 18
      const tone = 58 + Math.floor(rand() * 22)
      glass.ctx.fillStyle = `rgb(${tone}, ${tone + 26}, ${tone + 48})`
      glass.ctx.fillRect(x, y, w, h)
      if (rand() < busy) {
        lights.ctx.globalAlpha = 0.45 + rand() * 0.55
        lights.ctx.fillStyle = rooms[Math.floor(rand() * rooms.length)]
        lights.ctx.fillRect(x, y, w, h)
        lights.ctx.globalAlpha = 1
      }
    }
  }
  return { map: texture(glass.el), lights: texture(lights.el) }
}

/** Sandstone blocks: 4 arched windows by 4 floors, with stone courses. */
export const HERITAGE_CELLS = { cols: 4, rows: 4, width: 2.3, height: 3.4 }
export function makeHeritageTextures() {
  const rand = seededRandom(202)
  const { cols, rows } = HERITAGE_CELLS
  const s = 128
  const stone = canvas(cols * s, rows * s)
  const lights = canvas(cols * s, rows * s)
  const g = stone.ctx
  g.fillStyle = '#efe2cf'
  g.fillRect(0, 0, stone.el.width, stone.el.height)
  // Courses of cut stone, each block a slightly different tone.
  for (let y = 0; y < rows * s; y += 16) {
    const shift = (y / 16) % 2 ? 16 : 0
    for (let x = -32; x < cols * s; x += 32) {
      const v = 205 + Math.floor(rand() * 40)
      g.fillStyle = `rgb(${v}, ${v - 12}, ${v - 28})`
      g.fillRect(x + shift + 1, y + 1, 30, 14)
    }
  }
  lights.ctx.fillStyle = '#000'
  lights.ctx.fillRect(0, 0, lights.el.width, lights.el.height)
  const arch = (c: CanvasRenderingContext2D, cx: number, base: number, w: number, h: number) => {
    c.beginPath()
    c.moveTo(cx - w / 2, base)
    c.lineTo(cx - w / 2, base - h + w / 2)
    c.quadraticCurveTo(cx - w / 2, base - h + w * 0.12, cx, base - h)
    c.quadraticCurveTo(cx + w / 2, base - h + w * 0.12, cx + w / 2, base - h + w / 2)
    c.lineTo(cx + w / 2, base)
    c.closePath()
    c.fill()
  }
  for (let r = 0; r < rows; r++) {
    g.fillStyle = '#c79a6c'
    g.fillRect(0, r * s + s - 10, cols * s, 10)
    for (let c = 0; c < cols; c++) {
      const cx = c * s + s / 2
      const base = r * s + s - 26
      g.fillStyle = '#b98a5c'
      arch(g, cx, base + 4, 62, 92)
      g.fillStyle = '#33414f'
      arch(g, cx, base, 46, 78)
      if (rand() < 0.62) {
        lights.ctx.globalAlpha = 0.5 + rand() * 0.5
        lights.ctx.fillStyle = rand() < 0.8 ? '#ffbe6b' : '#8fe8dc'
        arch(lights.ctx, cx, base, 46, 78)
        lights.ctx.globalAlpha = 1
      }
      g.strokeStyle = '#b98a5c'
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(cx, base)
      g.lineTo(cx, base - 76)
      g.moveTo(cx - 23, base - 34)
      g.lineTo(cx + 23, base - 34)
      g.stroke()
    }
  }
  return { map: texture(stone.el), lights: texture(lights.el) }
}

/** Ground-floor shop windows: shelves and silhouettes behind glass. */
export function makeStorefrontTexture() {
  const rand = seededRandom(303)
  const { el, ctx } = canvas(1024, 256)
  const back = ctx.createLinearGradient(0, 0, 0, 256)
  back.addColorStop(0, '#ffe0b0')
  back.addColorStop(1, '#c98a4c')
  ctx.fillStyle = back
  ctx.fillRect(0, 0, 1024, 256)
  const goods = ['#b23a48', '#2f6f8f', '#3b7d5a', '#e0a030', '#6b4a8f', '#f3e4cc', '#8a4b2a']
  for (const shelf of [88, 150, 214]) {
    for (let x = 12; x < 1010; x += 14 + rand() * 18) {
      const w = 8 + rand() * 16
      const h = 14 + rand() * 30
      ctx.fillStyle = goods[Math.floor(rand() * goods.length)]
      ctx.fillRect(x, shelf - h, w, h)
    }
    ctx.fillStyle = '#5a3a22'
    ctx.fillRect(0, shelf, 1024, 6)
  }
  // Mullions and the door frame.
  ctx.fillStyle = '#1c222c'
  for (let x = 0; x <= 1024; x += 256) ctx.fillRect(x - 5, 0, 10, 256)
  ctx.fillRect(0, 0, 1024, 8)
  ctx.fillRect(0, 246, 1024, 10)
  return texture(el, false)
}

/** Soft round pool of light for under street lamps. */
export function makeLightPoolTexture() {
  const { el, ctx } = canvas(128, 128)
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, 128, 128)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return texture(el, false)
}

/** The floating word above the plaza, with fine scan lines like a projection. */
export function makeHologramTexture() {
  const { el, ctx } = canvas(1024, 320)
  const draw = () => {
    ctx.clearRect(0, 0, 1024, 320)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = "210px 'Rozha One', Georgia, serif"
    ctx.shadowColor = '#3EE6D2'
    ctx.shadowBlur = 34
    ctx.fillStyle = '#d9fffa'
    ctx.fillText('AURA', 512, 168, 960)
    ctx.shadowBlur = 0
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = 'rgba(0,0,0,0.4)'
    for (let y = 0; y < 320; y += 8) ctx.fillRect(0, y, 1024, 2.5)
    ctx.globalCompositeOperation = 'source-over'
  }
  draw()
  const t = texture(el, false)
  // Redraw once the display font has arrived.
  void document.fonts?.load("210px 'Rozha One'", 'AURA').then(() => {
    draw()
    t.needsUpdate = true
  })
  return t
}
