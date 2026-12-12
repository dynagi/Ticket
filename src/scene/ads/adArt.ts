import * as THREE from 'three'
import { ADS, type Ad, type AdArt } from '../../data/ads'
import { INVENTED_FILMS } from '../../data/cinema/films'
import { seededRandom } from '../utils'

// Draws every advert once, in a wide and a tall version, onto two picture sheets.

export const SHEET = { cols: 4, rows: 3 }
type Ctx = CanvasRenderingContext2D
type Posters = HTMLImageElement[]

const disc = (c: Ctx, x: number, y: number, r: number) => {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
}
const poly = (c: Ctx, pts: [number, number][]) => {
  c.beginPath()
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
  c.fill()
}
function skyline(c: Ctx, w: number, base: number, high: number, color: string, seed: number, windows?: string) {
  const rand = seededRandom(seed)
  for (let x = -10; x < w; ) {
    const bw = w * (0.04 + rand() * 0.06)
    const bh = high * (0.35 + rand() * 0.65)
    c.fillStyle = color
    c.fillRect(x, base - bh, bw, bh + 4)
    if (rand() < 0.2) disc(c, x + bw / 2, base - bh, bw * 0.4)
    if (windows) {
      c.fillStyle = windows
      for (let wy = base - bh + 8; wy < base - 8; wy += 13) for (let wx = x + 5; wx < x + bw - 6; wx += 10) if (rand() < 0.45) c.fillRect(wx, wy, 4, 6)
    }
    x += bw + rand() * 5
  }
}
function plane(c: Ctx, x: number, y: number, s: number, tilt: number, tail: string) {
  c.save()
  c.translate(x, y)
  c.rotate(tilt)
  c.scale(s, s)
  c.fillStyle = '#dfe8f3'
  poly(c, [[-18, -4], [-62, -58], [-46, -60], [16, -4]])
  c.fillStyle = '#ffffff'
  c.beginPath()
  c.ellipse(0, 0, 100, 13, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = tail
  poly(c, [[-96, -4], [-112, -46], [-92, -46], [-62, -6]])
  c.fillStyle = '#c9d6e6'
  poly(c, [[10, 5], [-52, 62], [-30, 62], [42, 5]])
  c.fillStyle = '#23344f'
  for (let k = -60; k < 66; k += 11) c.fillRect(k, -5, 5, 4)
  poly(c, [[78, -7], [92, -4], [88, 0], [74, -1]])
  c.restore()
}

/** Fills the box with one picture. `u` is a handy unit: a hundredth of the shorter side. */
const ART: Record<AdArt, (c: Ctx, w: number, h: number, accent: string, posters: Posters) => void> = {
  plane(c, w, h, accent) {
    const u = Math.min(w, h) / 100
    c.fillStyle = accent
    disc(c, w * 0.8, h * 0.26, 15 * u)
    c.fillStyle = 'rgba(255,255,255,0.85)'
    for (const [x, y, r] of [[0.1, 0.94, 22], [0.28, 1, 26], [0.5, 0.98, 20], [0.7, 1, 28], [0.92, 0.95, 24]]) disc(c, w * x, h * y, r * u)
    plane(c, w * 0.58, h * 0.47, u * 0.62, -0.2, accent)
  },
  globe(c, w, h, accent) {
    const u = Math.min(w, h) / 100
    const [x, y, r] = [w * 0.7, h * 0.52, 36 * u]
    c.strokeStyle = accent
    c.lineWidth = 0.9 * u
    for (let k = 0; k < 5; k++) {
      c.beginPath()
      c.ellipse(x, y, Math.max(1, (r * k) / 4), r, 0, 0, Math.PI * 2)
      c.stroke()
      c.beginPath()
      c.ellipse(x, y + (k - 2) * r * 0.42, Math.sqrt(Math.max(0, 1 - ((k - 2) * 0.42) ** 2)) * r, 5 * u, 0, 0, Math.PI * 2)
      c.stroke()
    }
    c.setLineDash([3 * u, 3 * u])
    c.strokeStyle = '#ffd46b'
    c.lineWidth = 1.5 * u
    c.beginPath()
    c.ellipse(x, y, r * 1.35, r * 0.6, -0.45, Math.PI * 0.9, Math.PI * 2.05)
    c.stroke()
    c.setLineDash([])
    plane(c, x + r * 1.12, y - r * 0.75, u * 0.2, -0.9, '#ffd46b')
  },
  train(c, w, h, accent) {
    const u = Math.min(w, h) / 100
    c.fillStyle = accent
    disc(c, w * 0.72, h * 0.42, 20 * u)
    c.fillStyle = 'rgba(70,20,70,0.55)'
    poly(c, [[0, h * 0.72], [w * 0.2, h * 0.45], [w * 0.38, h * 0.66], [w * 0.62, h * 0.4], [w * 0.85, h * 0.66], [w, h * 0.52], [w, h], [0, h]])
    c.fillStyle = '#f4f7ff'
    c.beginPath()
    c.moveTo(w, h * 0.66)
    c.lineTo(w * 0.44, h * 0.66)
    c.quadraticCurveTo(w * 0.3, h * 0.67, w * 0.24, h * 0.86)
    c.lineTo(w, h * 0.86)
    c.fill()
    c.fillStyle = '#1d2748'
    poly(c, [[w * 0.44, h * 0.69], [w * 0.36, h * 0.71], [w * 0.31, h * 0.775], [w * 0.44, h * 0.775]])
    for (let x = w * 0.48; x < w; x += 12 * u) c.fillRect(x, h * 0.7, 8 * u, h * 0.06)
    c.fillStyle = '#e0662f'
    c.fillRect(w * 0.26, h * 0.8, w, h * 0.025)
    c.fillStyle = '#2a1030'
    c.fillRect(0, h * 0.88, w, h * 0.02)
  },
  bus(c, w, h, accent) {
    const u = Math.min(w, h) / 100
    c.fillStyle = '#fff'
    for (let k = 0; k < 40; k++) disc(c, (k * 137.5) % w, (k * 61.8) % (h * 0.5), 0.45 * u)
    c.fillStyle = accent
    disc(c, w * 0.83, h * 0.24, 9 * u)
    c.fillStyle = '#171433'
    c.fillRect(0, h * 0.86, w, h)
    const [x, y, bw, bh] = [w * 0.4, h * 0.5, Math.min(w * 0.56, 120 * u), 34 * u]
    c.fillStyle = '#f7f2ea'
    c.beginPath()
    c.roundRect(x, y, bw, bh, 5 * u)
    c.fill()
    c.fillStyle = '#e0662f'
    c.fillRect(x, y + bh * 0.62, bw, bh * 0.14)
    c.fillStyle = '#ffcf7a'
    for (let k = 0; k < 6; k++) c.fillRect(x + 4 * u + (k * (bw - 8 * u)) / 6, y + bh * 0.16, (bw - 8 * u) / 6 - 2 * u, bh * 0.36)
    c.fillStyle = '#12101f'
    for (const k of [0.2, 0.78]) disc(c, x + bw * k, y + bh, 6.5 * u)
  },
  hotel(c, w, h, accent) {
    const u = Math.min(w, h) / 100
    c.fillStyle = accent
    disc(c, w * 0.74, h * 0.3, 14 * u)
    const x = w * 0.7
    c.fillStyle = '#3a1238'
    c.fillRect(x - 30 * u, h * 0.5, 60 * u, h)
    c.fillRect(x - 16 * u, h * 0.36, 32 * u, h)
    for (const [dx, y, r] of [[0, 0.36, 12], [-24, 0.5, 6], [24, 0.5, 6]]) {
      c.beginPath()
      c.ellipse(x + dx * u, h * y, r * u, r * 1.2 * u, 0, Math.PI, 0)
      c.fill()
    }
    c.fillStyle = '#ffd58a'
    for (let r = 0; r < 5; r++) for (let k = -4; k <= 4; k++) {
      const wx = x + k * 6.6 * u
      const wy = h * 0.56 + r * 9 * u
      if (wy < h) c.fillRect(wx - 1.8 * u, wy, 3.6 * u, 5.6 * u)
    }
  },
  pool(c, w, h, accent) {
    const u = Math.min(w, h) / 100
    c.fillStyle = accent
    disc(c, w * 0.76, h * 0.36, 16 * u)
    c.fillStyle = '#0b5f7a'
    c.fillRect(0, h * 0.56, w, h)
    c.fillStyle = 'rgba(255,255,255,0.4)'
    for (let k = 0; k < 16; k++) c.fillRect((k * 173) % w, h * 0.6 + ((k * 37) % 40) * 0.01 * h, (10 + (k % 4) * 6) * u, 0.8 * u)
    c.strokeStyle = '#06303f'
    c.fillStyle = '#06303f'
    c.lineWidth = 2.4 * u
    for (const [px, s] of [[0.93, 1], [0.58, 0.75]]) {
      c.beginPath()
      c.moveTo(w * px, h * 0.66)
      c.quadraticCurveTo(w * px - 6 * u * s, h * 0.45, w * px - 2 * u, h * 0.66 - 46 * u * s)
      c.stroke()
      for (let k = 0; k < 6; k++) {
        const a = -Math.PI + (k / 5) * Math.PI
        c.beginPath()
        c.ellipse(w * px - 2 * u + Math.cos(a) * 9 * u * s, h * 0.66 - 46 * u * s + Math.sin(a) * 4 * u * s, 11 * u * s, 2.4 * u * s, a * 0.5, 0, Math.PI * 2)
        c.fill()
      }
    }
  },
  cinema(c, w, h, accent) {
    const u = Math.min(w, h) / 100
    const x = w * 0.72
    const g = c.createRadialGradient(x, h * 0.42, 0, x, h * 0.42, 62 * u)
    g.addColorStop(0, 'rgba(255,255,255,0.95)')
    g.addColorStop(0.5, 'rgba(155,120,255,0.55)')
    g.addColorStop(1, 'rgba(155,120,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#fff'
    c.beginPath()
    c.roundRect(x - 38 * u, h * 0.42 - 21 * u, 76 * u, 42 * u, 3 * u)
    c.fill()
    c.fillStyle = '#6c3bff'
    poly(c, [[x - 8 * u, h * 0.42 - 11 * u], [x + 13 * u, h * 0.42], [x - 8 * u, h * 0.42 + 11 * u]])
    // Rows of seats, with people in some of them.
    for (let r = 0; r < 4; r++) {
      const y = h * 0.8 + r * 7 * u
      c.fillStyle = ['#5a1fb8', '#43148f', '#2e0c68', '#1d0745'][r]
      for (let s = -8; s <= 8; s++) {
        const sx = x + s * (9 + r * 1.6) * u
        c.beginPath()
        c.roundRect(sx - 3.8 * u, y, 7.6 * u, 14 * u, 2.4 * u)
        c.fill()
        if ((s * 3 + r * 5) % 4 === 0) {
          c.save()
          c.fillStyle = '#12042f'
          disc(c, sx, y - 1.5 * u, 3 * u)
          c.restore()
        }
      }
    }
    c.fillStyle = accent
    for (let k = 0; k < 22; k++) disc(c, x - 42 * u + k * 4 * u, h * 0.42 - 25 * u, 0.8 * u)
  },
  posters(c, w, h, _accent, posters) {
    const tall = h > w
    const n = tall ? 3 : 5
    const ph = h * (tall ? 0.36 : 0.62)
    const pw = ph / 1.5
    posters.slice(0, tall ? 4 : n).forEach((img, k) => {
      c.save()
      if (tall) c.translate(w * (k % 2 ? 0.74 : 0.28), h * (k < 2 ? 0.28 : 0.66))
      else c.translate(w * 0.43 + k * pw * 0.94, h * 0.46 + (k % 2 ? 10 : -10))
      c.rotate(((k % 2 ? 1 : -1) * Math.PI) / 48)
      c.shadowColor = 'rgba(0,0,0,0.6)'
      c.shadowBlur = 22
      c.drawImage(img, -pw / 2, -ph / 2, pw, ph)
      c.restore()
    })
  },
  concert(c, w, h, accent) {
    const u = Math.min(w, h) / 100
    for (const [x, a, color] of [[0.35, 0.35, '#ff5c7a'], [0.55, 0.1, '#b48cff'], [0.72, -0.1, '#3ee6d2'], [0.95, -0.4, accent]] as const) {
      c.save()
      c.globalAlpha = 0.5
      c.translate(w * x, 0)
      c.rotate(a)
      const g = c.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, color)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      c.fillStyle = g
      poly(c, [[-2 * u, 0], [2 * u, 0], [18 * u, h * 1.1], [-18 * u, h * 1.1]])
      c.restore()
    }
    c.fillStyle = '#14041f'
    for (let k = 0; k < 34; k++) {
      const x = (k / 33) * w
      const y = h * 0.92 + ((k * 7) % 5) * 1.6 * u
      disc(c, x, y, 4.4 * u)
      if (k % 3 === 0) {
        c.save()
        c.translate(x + 3 * u, y)
        c.rotate(0.3 - (k % 4) * 0.2)
        c.fillRect(-1.2 * u, -17 * u, 2.4 * u, 18 * u)
        c.restore()
      }
    }
    // The singer.
    const sx = w * 0.68
    disc(c, sx, h * 0.5, 4.6 * u)
    poly(c, [[sx - 6 * u, h * 0.57], [sx + 6 * u, h * 0.57], [sx + 8 * u, h * 0.9], [sx - 8 * u, h * 0.9]])
    c.save()
    c.translate(sx + 5 * u, h * 0.6)
    c.rotate(-2.4)
    c.fillRect(-1.4 * u, 0, 2.8 * u, 20 * u)
    c.restore()
  },
  festival(c, w, h, accent) {
    const u = Math.min(w, h) / 100
    const burst = (x: number, y: number, r: number, color: string) => {
      c.strokeStyle = color
      c.lineWidth = 1.2 * u
      for (let k = 0; k < 18; k++) {
        const a = (k / 18) * Math.PI * 2
        c.beginPath()
        c.moveTo(x + Math.cos(a) * r * 0.25, y + Math.sin(a) * r * 0.25)
        c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
        c.stroke()
        c.fillStyle = color
        disc(c, x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1, 0.9 * u)
      }
    }
    burst(w * 0.62, h * 0.28, 17 * u, accent)
    burst(w * 0.86, h * 0.4, 13 * u, '#ff9be0')
    burst(w * 0.48, h * 0.48, 10 * u, '#8df0ff')
    for (const [x, s, color] of [[0.6, 1.1, '#7a1230'], [0.85, 0.8, '#8f2a12']] as const) {
      c.fillStyle = color
      poly(c, [[w * x - 24 * u * s, h], [w * x - 24 * u * s, h - 18 * u * s], [w * x, h - 46 * u * s], [w * x + 24 * u * s, h - 18 * u * s], [w * x + 24 * u * s, h]])
    }
  },
  aura(c, w, h, accent) {
    const u = Math.min(w, h) / 100
    const x = h > w ? w / 2 : w * 0.76
    const y = h > w ? h * 0.36 : h * 0.46
    c.strokeStyle = accent
    for (let k = 0; k < 4; k++) {
      c.globalAlpha = 1 - k * 0.2
      c.lineWidth = (2.2 - k * 0.4) * u
      c.beginPath()
      c.ellipse(x, y + 18 * u, (24 + k * 8) * u, (7 + k * 2.4) * u, 0, 0, Math.PI * 2)
      c.stroke()
    }
    c.globalAlpha = 1
    // The AURA pavilion.
    c.save()
    c.translate(x, y - 6 * u)
    c.scale(1.5 * u, 1.5 * u)
    c.translate(-20, -20)
    c.fillStyle = '#ffc978'
    c.fill(new Path2D('M19.2 3h1.6v6h-1.6zM9 19c0-6 5-10 11-10s11 4 11 10zM7 19h26v2.5H7zM10 21.5h2.6v10H10zM27.4 21.5H30v10h-2.6zM6 31.5h28v2.6H6z'))
    c.restore()
  },
  city(c, w, h, accent) {
    const u = Math.min(w, h) / 100
    c.fillStyle = accent
    disc(c, w * 0.76, h * 0.38, 18 * u)
    skyline(c, w, h * 0.92, h * 0.6, '#2c2a7a', 5)
    skyline(c, w, h, h * 0.42, '#100f38', 9, '#ffd58a')
  },
}

const FONT = 'Sora, system-ui, sans-serif'
/** Breaks a title into lines that fit, as large as they can be. */
function fit(c: Ctx, text: string, width: number, height: number, max: number) {
  for (let size = max; size > 14; size -= 2) {
    c.font = `800 ${size}px ${FONT}`
    const lines: string[] = ['']
    for (const word of text.split(' ')) {
      const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word
      if (c.measureText(next).width > width && lines[lines.length - 1]) lines.push(word)
      else lines[lines.length - 1] = next
    }
    if (lines.length * size * 1.08 <= height && lines.every((l) => c.measureText(l).width <= width)) return { size, lines }
  }
  return { size: 14, lines: [text] }
}

function drawAd(c: Ctx, ad: Ad, w: number, h: number, posters: Posters) {
  const tall = h > w
  const [top, bottom, accent] = ad.colors
  const g = c.createLinearGradient(0, 0, w * 0.3, h)
  g.addColorStop(0, top)
  g.addColorStop(1, bottom)
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  // On tall screens the picture has the upper part to itself.
  c.save()
  c.beginPath()
  c.rect(0, 0, w, tall ? h * 0.66 : h)
  c.clip()
  ART[ad.art](c, w, tall ? h * 0.66 : h, accent, posters)
  c.restore()

  const pad = w * (tall ? 0.08 : 0.045)
  const shade = tall ? c.createLinearGradient(0, h * 0.52, 0, h * 0.72) : c.createLinearGradient(0, 0, w * 0.62, 0)
  shade.addColorStop(tall ? 0 : 1, 'rgba(5,6,22,0)')
  shade.addColorStop(tall ? 1 : 0, 'rgba(5,6,22,0.82)')
  c.fillStyle = shade
  c.fillRect(0, tall ? h * 0.52 : 0, w, h)

  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  const box = tall ? { w: w - pad * 2, h: h * 0.2 } : { w: w * 0.46, h: h * 0.56 }
  const { size, lines } = fit(c, ad.title.toUpperCase(), box.w, box.h, h * (tall ? 0.085 : 0.27))
  const blockH = lines.length * size * 1.08
  let y = tall ? h * 0.68 + size * 0.8 : (h - blockH) / 2 + size * 0.72
  c.fillStyle = '#ffffff'
  for (const l of lines) {
    c.fillText(l, pad, y)
    y += size * 1.08
  }
  c.fillStyle = accent
  const small = fit(c, ad.line, box.w, h * 0.12, Math.max(15, h * (tall ? 0.03 : 0.058)))
  c.font = `600 ${small.size}px ${FONT}`
  for (const l of small.lines) {
    c.fillText(l, pad, y + size * 0.05)
    y += small.size * 1.25
  }
  // Signature.
  c.fillStyle = '#ffffff'
  c.font = `800 ${h * (tall ? 0.026 : 0.06)}px ${FONT}`
  // Left out where the words already reach the foot of the screen.
  if (ad.art !== 'aura' && y + size * 0.05 < h - pad * 0.9 - h * (tall ? 0.03 : 0.06)) c.fillText('AURA', pad, h - pad * (tall ? 1 : 0.9))
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })

/** Both picture sheets. Drawn at once, then again when the font and the film posters have arrived. */
export function makeAdSheets(sharp: boolean) {
  const make = (cw: number, ch: number) => {
    const el = document.createElement('canvas')
    el.width = cw * SHEET.cols
    el.height = ch * SHEET.rows
    const t = new THREE.CanvasTexture(el)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    const ctx = el.getContext('2d')!
    const draw = (posters: Posters) => {
      ADS.forEach((ad, i) => {
        ctx.save()
        ctx.translate((i % SHEET.cols) * cw, Math.floor(i / SHEET.cols) * ch)
        ctx.beginPath()
        ctx.rect(0, 0, cw, ch)
        ctx.clip()
        drawAd(ctx, ad, cw, ch, posters)
        ctx.restore()
      })
      t.needsUpdate = true
    }
    draw([])
    return { t, draw }
  }
  const k = sharp ? 1 : 0.5
  const wide = make(896 * k, 448 * k)
  const tall = make(384 * k, 768 * k)
  let gone = false
  // The cinema's own invented films, which every copy of the project has.
  void Promise.all([
    Promise.all(INVENTED_FILMS.slice(0, 5).map((f) => loadImage(f.posterUrl))),
    import('@fontsource/sora/latin-800.css').then(() => document.fonts.load('800 64px Sora')),
    import('@fontsource/sora/latin-600.css').then(() => document.fonts.load('600 64px Sora')),
  ])
    .then(([images]) => {
      if (gone) return
      const posters = images.filter((x) => x !== null)
      wide.draw(posters)
      tall.draw(posters)
    })
    .catch(() => undefined)
  return {
    wide: wide.t,
    tall: tall.t,
    dispose() {
      gone = true
      wide.t.dispose()
      tall.t.dispose()
    },
  }
}
