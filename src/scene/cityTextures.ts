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

/** More kinds of facade, each with its own window pattern. `lights` is which rooms are lit at night. */
export const FACADES = {
  /** Tall pale piers between narrow strips of glass. */
  fins: { cols: 12, rows: 12, width: 1.15, height: 3.5 },
  /** Brick with separate framed windows and a ledge on every floor. */
  brick: { cols: 6, rows: 8, width: 1.9, height: 3.2 },
  /** Flats: wide windows behind balcony rails. */
  homes: { cols: 5, rows: 8, width: 2.9, height: 3.1 },
}
export type Facade = keyof typeof FACADES
export function makeFacadeTextures(kind: Facade) {
  const rand = seededRandom(kind.length * 97 + kind.charCodeAt(0))
  const { cols, rows } = FACADES[kind]
  const cw = kind === 'fins' ? 48 : kind === 'brick' ? 80 : 112
  const ch = 80
  const wall = canvas(cols * cw, rows * ch)
  const lights = canvas(cols * cw, rows * ch)
  const g = wall.ctx
  const l = lights.ctx
  g.fillStyle = kind === 'fins' ? '#e6e9ee' : kind === 'brick' ? '#dccfc4' : '#eeeae4'
  g.fillRect(0, 0, wall.el.width, wall.el.height)
  l.fillStyle = '#000'
  l.fillRect(0, 0, lights.el.width, lights.el.height)
  if (kind === 'brick') {
    for (let y = 0; y < wall.el.height; y += 8) {
      for (let x = (y / 8) % 2 ? -8 : 0; x < wall.el.width; x += 16) {
        const v = 196 + Math.floor(rand() * 46)
        g.fillStyle = `rgb(${v}, ${v - 8}, ${v - 14})`
        g.fillRect(x + 1, y + 1, 14, 6)
      }
    }
  }
  const rooms = kind === 'homes' ? ['#ffd08a', '#ffe1b0', '#ffc070', '#ffe9c9'] : ['#ffd9a0', '#ffc67a', '#ffe9c9', '#bfe9ff', '#c9b8ff']
  for (let r = 0; r < rows; r++) {
    const busy = kind === 'homes' ? 0.5 : rand() < 0.2 ? 0.75 : 0.34
    for (let c = 0; c < cols; c++) {
      const x = c * cw
      const y = r * ch
      const [wx, wy, ww, wh] = kind === 'fins' ? [x + 15, y + 6, cw - 22, ch - 14] : kind === 'brick' ? [x + 20, y + 14, 40, 48] : [x + 14, y + 12, cw - 28, 46]
      const tone = 62 + Math.floor(rand() * 36)
      if (kind !== 'fins') {
        g.fillStyle = kind === 'brick' ? '#f1e8dc' : '#b9b4ac'
        g.fillRect(wx - 5, wy - 5, ww + 10, wh + 10)
      }
      g.fillStyle = `rgb(${tone}, ${tone + 22}, ${tone + 40})`
      g.fillRect(wx, wy, ww, wh)
      if (rand() < busy) {
        l.globalAlpha = 0.35 + rand() * 0.65
        l.fillStyle = rooms[Math.floor(rand() * rooms.length)]
        l.fillRect(wx, wy, ww, wh)
        l.globalAlpha = 1
        if (rand() < 0.4) {
          // Half-drawn curtains.
          l.fillStyle = 'rgba(0,0,0,0.5)'
          l.fillRect(wx, wy, ww * 0.35, wh)
        }
      }
      g.strokeStyle = kind === 'brick' ? '#f1e8dc' : '#c9ced6'
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(wx + ww / 2, wy)
      g.lineTo(wx + ww / 2, wy + wh)
      g.stroke()
      if (kind === 'homes') {
        // Balcony: slab, rail and bars, with a plant now and then.
        g.fillStyle = '#8f8a84'
        g.fillRect(x + 6, y + 64, cw - 12, 7)
        g.fillRect(x + 6, y + 40, cw - 12, 3)
        for (let b = x + 8; b < x + cw - 8; b += 7) g.fillRect(b, y + 40, 1.6, 25)
        if (rand() < 0.4) {
          g.fillStyle = '#5b8a4a'
          g.beginPath()
          g.arc(x + 24 + rand() * 60, y + 46, 9, 0, 7)
          g.fill()
        }
      }
    }
    if (kind === 'brick') {
      g.fillStyle = '#efe4d6'
      g.fillRect(0, r * ch + ch - 8, cols * cw, 6)
    }
  }
  return { map: texture(wall.el), lights: texture(lights.el) }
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

/** Names over the shops: one column per kind of shop in the storefront sheet, four names each. */
export const SHOP_NAMES = { cols: 8, rows: 4 }
export function makeShopNameTexture() {
  const names = [
    ['Nila Silks', 'Saree Mahal', 'Resham House', 'Banaras Weaves'],
    ['Mithai Ghar', 'Laddoo Lane', 'Kesar Sweets', 'Gulab & Co'],
    ['Chai Junction', 'Filter Kaapi', 'Cutting Chai', 'Monsoon Café'],
    ['Book Bazaar', 'Pustak House', 'The Last Page', 'Kitab Corner'],
    ['Phool Gali', 'Marigold', 'Jasmine & Rose', 'Garland House'],
    ['Pixel Point', 'Neon Gadgets', 'Byte Bazaar', 'Screen Street'],
    ['Clay & Brass', 'Mitti Studio', 'Pital House', 'Terracotta'],
    ['Darzi & Sons', 'Kurta Co', 'Thread & Tale', 'The Tailor'],
  ]
  const W = 256
  const H = 64
  const { el, ctx } = canvas(W * SHOP_NAMES.cols, H * SHOP_NAMES.rows)
  const draw = () => {
    ctx.fillStyle = '#0a0e1a'
    ctx.fillRect(0, 0, el.width, el.height)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#fff'
    names.forEach((list, c) =>
      list.forEach((name, r) => {
        ctx.font = `700 ${r % 2 ? 34 : 38}px ${r % 2 ? 'Sora, sans-serif' : "'Rozha One', Georgia, serif"}`
        ctx.fillText(name, (c + 0.5) * W, (r + 0.54) * H, W - 22)
      }),
    )
  }
  draw()
  const t = texture(el, false)
  void Promise.all([document.fonts?.load("38px 'Rozha One'"), document.fonts?.load('700 34px Sora')]).then(() => {
    draw()
    t.needsUpdate = true
  })
  return t
}

/** Neon signs that stick out from a wall, letters stacked from top to bottom. */
export const BLADES = { cols: 8, rows: 2 }
export function makeBladeTexture() {
  const words = ['CAFE', 'MUSIC', 'BOOKS', 'DANCE', 'SILK', 'CHAI', 'HOTEL', 'GAMES', 'TANDOOR', 'JAZZ', 'DOSA', 'ART', 'KITES', 'STUDIO', 'SPICE', 'RADIO']
  const colors = ['#3EE6D2', '#FF5C7A', '#FFB547', '#B48CFF', '#FF8A3D', '#8df0a8', '#4FA8FF', '#ff9be0']
  const W = 128
  const H = 512
  const { el, ctx } = canvas(W * BLADES.cols, H * BLADES.rows)
  const draw = () => {
    ctx.fillStyle = '#0b0f1d'
    ctx.fillRect(0, 0, el.width, el.height)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    words.forEach((word, i) => {
      const x = (i % BLADES.cols) * W
      const y = Math.floor(i / BLADES.cols) * H
      const color = colors[i % colors.length]
      ctx.strokeStyle = color
      ctx.lineWidth = 7
      ctx.strokeRect(x + 11, y + 11, W - 22, H - 22)
      const step = (H - 70) / word.length
      const size = Math.min(78, step * 0.98)
      ctx.font = `800 ${size}px Sora, system-ui, sans-serif`
      ctx.fillStyle = color
      ;[...word].forEach((ch, k) => ctx.fillText(ch, x + W / 2, y + 35 + step * (k + 0.53)))
    })
  }
  draw()
  const t = texture(el, false)
  void document.fonts?.load('800 64px Sora').then(() => {
    draw()
    t.needsUpdate = true
  })
  return t
}

/** Looking into a landmark's glass hall: two lit floors, hanging lamps and people, behind slim mullions. */
export function makeHallTextures() {
  const rand = seededRandom(73)
  const [w, h] = [2048, 512]
  const draw = (night: boolean) => {
    const el = document.createElement('canvas')
    el.width = w
    el.height = h
    const ctx = el.getContext('2d')!
    const sky = ctx.createLinearGradient(0, 0, 0, h)
    if (night) {
      sky.addColorStop(0, '#6b4a2c')
      sky.addColorStop(0.45, '#a87440')
      sky.addColorStop(0.5, '#5b3d26')
      sky.addColorStop(1, '#b98250')
    } else {
      sky.addColorStop(0, '#a9d3ee')
      sky.addColorStop(0.5, '#6da5cb')
      sky.addColorStop(1, '#3f6f92')
    }
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)
    if (night) {
      for (const floor of [h * 0.5, h]) {
        for (let x = 30; x < w; x += 74 + rand() * 40) {
          // Pools of light from hanging lamps.
          const g = ctx.createRadialGradient(x, floor - 170, 0, x, floor - 170, 120)
          g.addColorStop(0, 'rgba(255,226,170,0.95)')
          g.addColorStop(0.12, 'rgba(255,205,140,0.45)')
          g.addColorStop(1, 'rgba(255,190,120,0)')
          ctx.fillStyle = g
          ctx.fillRect(x - 120, floor - 250, 240, 250)
        }
        for (let x = 10; x < w; x += 22 + rand() * 60) {
          ctx.fillStyle = `rgba(38,22,18,${0.55 + rand() * 0.35})`
          const tall = 46 + rand() * 12
          ctx.fillRect(x, floor - tall, 13, tall)
          ctx.beginPath()
          ctx.arc(x + 6.5, floor - tall - 7, 6.5, 0, Math.PI * 2)
          ctx.fill()
        }
        for (let x = 60; x < w; x += 230 + rand() * 160) {
          ctx.fillStyle = ['#3EE6D2', '#8fd0ff', '#ffc978'][Math.floor(rand() * 3)]
          ctx.fillRect(x, floor - 150, 84, 36)
        }
      }
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.16)'
      for (let x = -200; x < w; x += 260) {
        ctx.beginPath()
        ctx.moveTo(x, h)
        ctx.lineTo(x + 190, 0)
        ctx.lineTo(x + 270, 0)
        ctx.lineTo(x + 80, h)
        ctx.fill()
      }
    }
    ctx.fillStyle = night ? '#120c10' : '#e6edf4'
    for (let x = 0; x <= w; x += 64) ctx.fillRect(x - 2, 0, 4, h)
    for (const y of [0, h * 0.25, h * 0.5, h * 0.75, h - 4]) ctx.fillRect(0, y, w, y === h * 0.5 ? 16 : 4)
    const t = new THREE.CanvasTexture(el)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  return { map: draw(false), lights: draw(true) }
}
