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
export const TOWER_CELLS = { cols: 8, rows: 16, width: 1.9, height: 3.3 }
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
    const busy = rand() < 0.14 ? 0.8 : rand() < 0.35 ? 0.05 : 0.26
    for (let c = 0; c < cols; c++) {
      const x = c * cw + 4
      const y = r * ch + 13
      const w = cw - 8
      const h = ch - 26
      const tone = 84 + Math.floor(rand() * 34)
      glass.ctx.fillStyle = `rgb(${tone}, ${tone + 30}, ${tone + 52})`
      glass.ctx.fillRect(x, y, w, h)
      if (rand() < busy) {
        lights.ctx.globalAlpha = 0.3 + rand() * 0.7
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

/** Ground-floor shop windows, eight kinds of shop in a 4 × 2 sheet; each building shows one. */
export const STOREFRONT_CELLS = { cols: 4, rows: 2 }
export function makeStorefrontTexture() {
  const rand = seededRandom(303)
  const W = 512
  const H = 256
  const { el, ctx } = canvas(W * STOREFRONT_CELLS.cols, H * STOREFRONT_CELLS.rows)
  const pick = (list: string[]) => list[Math.floor(rand() * list.length)]
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  const disc = (color: string, x: number, y: number, rx: number, ry = rx) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  const shelves = (ys: number[], color: string) => ys.forEach((y) => rect(color, 0, y, W, 6))
  const bright = ['#b23a48', '#2f6f8f', '#3b7d5a', '#e0a030', '#6b4a8f', '#e8d7b8', '#c2592e', '#c2185b']

  const shops: { wall: [string, string]; draw: () => void }[] = [
    {
      // Sarees: bolts of cloth hanging in folds.
      wall: ['#f2d3a8', '#b07a4e'],
      draw: () => {
        for (let x = 14; x < W - 30; x += 40) {
          const c = pick(bright)
          rect(c, x, 26, 32, 176)
          rect('rgba(0,0,0,0.18)', x + 10, 26, 5, 176)
          rect('rgba(0,0,0,0.18)', x + 23, 26, 4, 176)
          rect('#f0c75e', x, 186, 32, 8)
        }
      },
    },
    {
      // Sweets: trays stacked on stepped counters.
      wall: ['#ffe9cf', '#d9a066'],
      draw: () => {
        shelves([120, 170, 222], '#8a5a34')
        for (const y of [120, 170, 222]) for (let x = 22; x < W; x += 34) disc(pick(['#f2a93b', '#f6e3b4', '#c9772b', '#e8c0a0', '#8fae5d']), x, y - 10, 15, 12)
        for (let x = 64; x < W; x += 128) disc('#fff2cf', x, 40, 16, 10)
      },
    },
    {
      // Café: pendant lamps, tables and people.
      wall: ['#a9683c', '#4a2a1c'],
      draw: () => {
        for (let x = 60; x < W; x += 98) {
          rect('#2a1a12', x - 1, 0, 2, 44)
          disc('#ffe2a0', x, 52, 15, 12)
        }
        for (let x = 50; x < W; x += 120) {
          rect('#2a1a12', x, 176, 64, 6)
          rect('#2a1a12', x + 29, 182, 6, 60)
          for (const dx of [-10, 74]) {
            disc('#3a2418', x + dx, 130, 12)
            rect(pick(bright), x + dx - 14, 142, 28, 64)
          }
        }
      },
    },
    {
      // Books.
      wall: ['#ecd2a4', '#a87442'],
      draw: () => {
        shelves([84, 146, 210], '#5a3a22')
        for (const y of [84, 146, 210]) for (let x = 8; x < W - 8; x += 8 + rand() * 9) rect(pick(bright), x, y - 30 - rand() * 18, 7, 48)
        shelves([84, 146, 210], '#5a3a22')
      },
    },
    {
      // Flowers: garlands above, buckets below.
      wall: ['#cfe0c0', '#6f8f62'],
      draw: () => {
        for (let x = 20; x < W; x += 26) for (let y = 14; y < 110; y += 13) disc(x % 52 < 26 ? '#f39a1f' : '#f6d743', x, y, 7)
        for (let x = 36; x < W; x += 64) {
          for (let k = 0; k < 9; k++) disc(pick(['#e0526e', '#f7f0e0', '#b3457f', '#f0b43a']), x + (rand() - 0.5) * 44, 160 + rand() * 26, 9)
          rect('#5f6f7a', x - 20, 188, 40, 46)
        }
      },
    },
    {
      // Electronics: cool screens on a dark wall.
      wall: ['#3a4c66', '#1c2636'],
      draw: () => {
        for (let x = 22; x < W - 80; x += 98) {
          rect('#0c1018', x, 36, 80, 52)
          rect(pick(['#4fd6e8', '#7aa8ff', '#f07aa0', '#ffd070']), x + 4, 40, 72, 44)
          rect('#0c1018', x + 8, 122, 64, 42)
          rect(pick(['#4fd6e8', '#9fe8b0', '#ffd070']), x + 11, 125, 58, 36)
        }
        rect('#8fa0b8', 0, 176, W, 8)
      },
    },
    {
      // Pottery and brass.
      wall: ['#e6c19a', '#9c6238'],
      draw: () => {
        shelves([104, 176, 236], '#6b4327')
        for (const y of [104, 176, 236]) for (let x = 34; x < W; x += 52) {
          const c = pick(['#b5532f', '#cf8a3a', '#2f6f8f', '#d9b25a'])
          disc(c, x, y - 18, 18, 18)
          rect(c, x - 8, y - 46, 16, 14)
        }
      },
    },
    {
      // Tailor: mannequins.
      wall: ['#e9dccb', '#a98f78'],
      draw: () => {
        for (let x = 60; x < W; x += 98) {
          const c = pick(bright)
          disc('#d8b48c', x, 56, 13)
          ctx.fillStyle = c
          ctx.beginPath()
          ctx.moveTo(x - 20, 74)
          ctx.lineTo(x + 20, 74)
          ctx.lineTo(x + 34, 208)
          ctx.lineTo(x - 34, 208)
          ctx.fill()
          rect('#3a2a20', x - 2, 208, 4, 36)
        }
      },
    },
  ]
  shops.forEach(({ wall, draw }, i) => {
    ctx.save()
    ctx.translate((i % STOREFRONT_CELLS.cols) * W, Math.floor(i / STOREFRONT_CELLS.cols) * H)
    ctx.beginPath()
    ctx.rect(0, 0, W, H)
    ctx.clip()
    const back = ctx.createLinearGradient(0, 0, 0, H)
    back.addColorStop(0, wall[0])
    back.addColorStop(1, wall[1])
    ctx.fillStyle = back
    ctx.fillRect(0, 0, W, H)
    draw()
    // Glass: a soft reflection, then the steel frame.
    ctx.fillStyle = 'rgba(255,255,255,0.10)'
    ctx.beginPath()
    ctx.moveTo(60, 0)
    ctx.lineTo(150, 0)
    ctx.lineTo(40, H)
    ctx.lineTo(-50, H)
    ctx.fill()
    for (const x of [0, W / 3, (W * 2) / 3, W]) rect('#1c222c', x - 5, 0, 10, H)
    rect('#1c222c', 0, 0, W, 8)
    rect('#1c222c', 0, H - 12, W, 12)
    ctx.restore()
  })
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
