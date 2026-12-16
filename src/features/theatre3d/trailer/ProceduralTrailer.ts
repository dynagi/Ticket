// The trailer drawn in code, for when the film has no video: 26 seconds of an opening card,
// a rainy city at dusk, lightning, quick cuts and the title. Ported from the reference, with
// the film's own title, format and certificate. It also says when the sound should hit.

export const TRAILER_LENGTH = 26
const W = 1024
const H = 427

export type Sfx = 'hit' | 'tick' | 'thunder' | 'big' | 'air'
/** A moment in the trailer: a sound to play, and/or a change of music mood (0 to 4). */
export interface TrailerEvent {
  at: number
  sfx: Sfx | null
  mood?: number
}

function events(): TrailerEvent[] {
  const ev: TrailerEvent[] = [
    { at: 4, sfx: 'hit', mood: 1 },
    { at: 10, sfx: 'hit', mood: 2 },
    { at: 11.2, sfx: 'thunder' },
    { at: 12.6, sfx: 'thunder' },
    { at: 14.1, sfx: 'thunder' },
    { at: 15, sfx: 'hit', mood: 3 },
    { at: 20, sfx: 'big', mood: 4 },
    { at: 0.05, sfx: null, mood: 0 },
  ]
  for (let t = 15.62; t < 20; t += 0.62) ev.push({ at: t, sfx: 'tick' })
  return ev
}

export interface TrailerInfo {
  title: string
  format: string
  certificate: string | null
  /** Picture height at 1024 wide: 427 for 2.4:1, 539 for IMAX's 1.90:1. */
  height?: number
}

export class ProceduralTrailer {
  readonly canvas: HTMLCanvasElement
  readonly events = events()
  private g: CanvasRenderingContext2D
  private seed = 11
  private city: { x: number; w: number; h: number; win: [number, number][] }[] = []
  private drops: { x: number; y: number; s: number }[]
  private bokeh: { x: number; y: number; r: number; c: string }[]
  private info: TrailerInfo
  /** Canvas height, and how far the 427-high picture is moved down to centre in it. */
  private h: number
  private oy: number

  constructor(info: TrailerInfo) {
    this.info = info
    this.canvas = document.createElement('canvas')
    this.h = info.height ?? H
    this.oy = (this.h - H) / 2
    this.canvas.width = W
    this.canvas.height = this.h
    const g = this.canvas.getContext('2d')
    if (!g) throw new Error('No 2D canvas')
    this.g = g
    let x = 0
    while (x < 1300) {
      const w = 34 + this.rnd() * 70
      const h = 90 + this.rnd() * 210
      const win: [number, number][] = []
      for (let wy = 14; wy < h - 10; wy += 16) for (let wx = 8; wx < w - 8; wx += 13) if (this.rnd() < 0.32) win.push([wx, wy])
      this.city.push({ x, w, h, win })
      x += w + 3
    }
    this.drops = Array.from({ length: 260 }, () => ({ x: this.rnd() * 1100, y: this.rnd() * 600, s: 9 + this.rnd() * 12 }))
    const colours = ['#ff4fa3', '#ffc83d', '#6fd3ff', '#7a5cff']
    this.bokeh = Array.from({ length: 40 }, () => ({ x: this.rnd() * 1024, y: this.rnd() * 427, r: 10 + this.rnd() * 40, c: colours[Math.floor(this.rnd() * 4)] }))
  }

  private rnd() {
    this.seed = (this.seed * 16807) % 2147483647
    return (this.seed - 1) / 2147483646
  }

  private cityDraw(off: number, light: number) {
    const g = this.g
    for (const b of this.city) {
      const x = (((b.x + off) % 1300) + 1300) % 1300 - 120
      g.fillStyle = '#0b0a24'
      g.fillRect(x, H - b.h, b.w, b.h + this.oy)
      g.fillStyle = `rgba(255,205,100,${0.85 * light})`
      for (const [wx, wy] of b.win) g.fillRect(x + wx, H - b.h + wy, 5, 8)
    }
  }

  private rain(k: number, a: number, slant: number) {
    const g = this.g
    g.strokeStyle = `rgba(220,225,255,${a})`
    g.lineWidth = 1.3
    g.beginPath()
    for (const d of this.drops) {
      const y = ((d.y + k * 700) % (this.h + 40)) - 20 - this.oy
      const x = (d.x - k * 80 * slant) % 1100
      g.moveTo(x, y)
      g.lineTo(x - 3 * slant, y + d.s)
    }
    g.stroke()
  }

  private caption(text: string, k: number, a0: number, a1: number, size = 30) {
    if (k < a0 || k > a1) return
    const g = this.g
    g.globalAlpha = Math.max(0, Math.min(1, (k - a0) / 0.5, (a1 - k) / 0.5))
    g.fillStyle = '#fff'
    g.font = `500 ${size}px Sora, Arial, sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, 512, 370)
    g.globalAlpha = 1
  }

  /** How bright the lightning flashes are drawn: 1 normally, low when flashes are turned off. */
  flashScale = 1

  /** Draws the frame at `t` seconds. Returns the lightning flash, 0 to 1, for the room's glow. */
  draw(t: number): number {
    const g = this.g
    let flash = 0
    g.setTransform(1, 0, 0, 1, 0, this.oy)
    g.shadowBlur = 0
    g.globalAlpha = 1
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const title = this.info.title.toUpperCase()
    if (t < 4) {
      g.fillStyle = '#000'
      g.fillRect(0, -this.oy, W, this.h)
      g.globalAlpha = Math.max(0, Math.min(1, t / 1.1, (4 - t) / 0.8))
      g.fillStyle = '#EFEAFF'
      g.font = '600 58px Sora, Arial, sans-serif'
      g.fillText('AURA PICTURES', W / 2, H / 2 - 12)
      g.font = '400 22px Sora, Arial, sans-serif'
      g.fillText('presents', W / 2, H / 2 + 40)
      const sx = (t / 4) * (W + 500) - 250
      g.globalCompositeOperation = 'lighter'
      const gr = g.createLinearGradient(sx - 110, 0, sx + 110, 0)
      gr.addColorStop(0, 'rgba(255,201,60,0)')
      gr.addColorStop(0.5, 'rgba(255,201,60,.4)')
      gr.addColorStop(1, 'rgba(255,201,60,0)')
      g.fillStyle = gr
      g.fillRect(0, H / 2 - 60, W, 90)
      g.globalCompositeOperation = 'source-over'
      g.globalAlpha = 1
    } else if (t < 10) {
      const k = t - 4
      const sky = g.createLinearGradient(0, -this.oy, 0, H + this.oy)
      sky.addColorStop(0, '#1a0e44')
      sky.addColorStop(0.62, '#7b2e78')
      sky.addColorStop(1, '#ff8a5b')
      g.fillStyle = sky
      g.fillRect(0, -this.oy, W, this.h)
      g.fillStyle = '#ffc83d'
      g.beginPath()
      g.arc(760 - k * 8, 140, 40, 0, 7)
      g.fill()
      this.cityDraw(-k * 16, 1)
      this.rain(k, 0.45, 1)
      this.caption('This monsoon,', k, 0.8, 5.6)
      if (k < 0.4) {
        g.fillStyle = `rgba(0,0,0,${1 - k / 0.4})`
        g.fillRect(0, -this.oy, W, this.h)
      }
    } else if (t < 15) {
      const k = t - 10
      for (const tf of [1.2, 2.6, 4.1]) if (k > tf) flash = Math.max(flash, Math.exp(-(k - tf) * 5) * this.flashScale)
      g.fillStyle = '#070a22'
      g.fillRect(0, -this.oy, W, this.h)
      this.cityDraw(-90 - k * 6, 0.35)
      g.fillStyle = '#000'
      g.fillRect(380, 300, 260, 127 + this.oy)
      g.beginPath()
      g.arc(512, 236, 15, 0, 7)
      g.fill()
      g.beginPath()
      g.moveTo(488, 252)
      g.lineTo(536, 252)
      g.lineTo(552, 302)
      g.lineTo(472, 302)
      g.fill()
      this.rain(k, 0.6, 1.6)
      if (flash > 0.35) {
        g.strokeStyle = 'rgba(235,240,255,.95)'
        g.lineWidth = 3
        g.beginPath()
        let x = 200 + ((Math.floor(k * 3) * 137) % 600)
        let y = -this.oy
        g.moveTo(x, y)
        while (y < 260) {
          x += ((x * 7 + y * 3) % 60) - 30
          y += 26
          g.lineTo(x, y)
        }
        g.stroke()
      }
      g.fillStyle = `rgba(215,222,255,${flash * 0.75})`
      g.fillRect(0, -this.oy, W, this.h)
      this.caption('One city. One night.', k, 1.6, 4.8)
    } else if (t < 20) {
      const k = t - 15
      const cut = Math.floor(k / 0.62) % 4
      if (cut === 0) {
        g.fillStyle = '#0a0614'
        g.fillRect(0, -this.oy, W, this.h)
        g.shadowColor = '#ff4fa3'
        g.shadowBlur = 30
        g.strokeStyle = '#ff7cc0'
        g.lineWidth = 6
        g.strokeRect(300, 130, 424, 150)
        g.fillStyle = '#ffd1ea'
        g.font = '700 70px Sora, Arial, sans-serif'
        g.fillText('OPEN 24×7', 512, 207)
        g.shadowBlur = 0
      } else if (cut === 1) {
        g.fillStyle = '#04050e'
        g.fillRect(0, -this.oy, W, this.h)
        g.lineWidth = 4
        for (let i = 0; i < 16; i++) {
          const red = i % 2
          g.strokeStyle = red ? 'rgba(255,60,60,.9)' : 'rgba(255,245,220,.9)'
          g.shadowColor = g.strokeStyle
          g.shadowBlur = 14
          const x = ((((k * (red ? -900 : 1100) + i * 173) % 1500) + 1500) % 1500) - 300
          g.beginPath()
          g.moveTo(x, 230 + i * 9)
          g.lineTo(x + 320, 230 + i * 9)
          g.stroke()
        }
        g.shadowBlur = 0
      } else if (cut === 2) {
        g.fillStyle = '#12173a'
        g.fillRect(0, -this.oy, W, this.h)
        for (const b of this.bokeh) {
          g.globalAlpha = 0.45
          g.fillStyle = b.c
          g.beginPath()
          g.arc(b.x, b.y + k * 10, b.r, 0, 7)
          g.fill()
        }
        g.globalAlpha = 1
        this.rain(k, 0.5, 0.3)
      } else {
        g.fillStyle = '#000'
        g.fillRect(0, -this.oy, W, this.h)
        g.fillStyle = '#fff'
        g.font = '700 64px Sora, Arial, sans-serif'
        g.fillText('NO ONE IS SAFE', 512, 213)
      }
    } else {
      const k = t - 20
      g.fillStyle = '#000'
      g.fillRect(0, -this.oy, W, this.h)
      this.rain(k, 0.25, 1)
      const s = 1 + Math.max(0, 0.15 - k * 0.1)
      g.save()
      g.translate(512, 190)
      g.scale(s, s)
      g.shadowColor = '#8f72ff'
      g.shadowBlur = 36
      g.fillStyle = '#EFEAFF'
      g.font = '700 104px Sora, Arial, sans-serif'
      g.fillText(title, 0, 0, 940)
      g.restore()
      g.shadowBlur = 0
      if (k > 1.4) {
        g.globalAlpha = Math.min(1, (k - 1.4) / 0.6)
        g.fillStyle = '#ffc83d'
        g.font = '500 28px Sora, Arial, sans-serif'
        g.fillText(`In cinemas now · ${this.info.format}`, 512, 290)
        if (this.info.certificate) {
          g.strokeStyle = '#EFEAFF'
          g.lineWidth = 2
          g.strokeRect(462, 325, 100, 32)
          g.fillStyle = '#EFEAFF'
          g.font = '500 18px Sora, Arial, sans-serif'
          g.fillText(this.info.certificate, 512, 342, 92)
        }
        g.globalAlpha = 1
      }
      if (k > 5.4) {
        g.fillStyle = `rgba(0,0,0,${Math.min(1, (k - 5.4) / 0.6)})`
        g.fillRect(0, -this.oy, W, this.h)
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0)
    return flash
  }
}
