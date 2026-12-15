import * as THREE from 'three'

import { artImage, cover } from './generatedArt'

export const FONTS_READY =
  typeof document !== 'undefined'
    ? Promise.all([document.fonts.load('64px "Rozha One"'), document.fonts.load('600 32px "Mukta"')]).catch(() => undefined)
    : Promise.resolve()

/**
 * A painted shop sign: gold-bordered board with a title in Rozha One and a subtitle in Mukta.
 * Draws immediately, then redraws once the web fonts have loaded.
 */
export function makeSignTexture({
  title,
  subtitle,
  accent,
  background = '#3a1d0e',
  width = 1024,
  height = 192,
}: {
  title: string
  subtitle?: string
  accent: string
  background?: string
  width?: number
  height?: number
}): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8

  const draw = () => {
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = background
    ctx.fillRect(0, 0, width, height)
    // Gold frame with an inner accent line.
    ctx.strokeStyle = '#e7b45a'
    ctx.lineWidth = 10
    ctx.strokeRect(5, 5, width - 10, height - 10)
    ctx.strokeStyle = accent
    ctx.lineWidth = 4
    ctx.strokeRect(20, 20, width - 40, height - 40)
    // Small diamond ornaments at each end.
    ctx.fillStyle = '#e7b45a'
    for (const x of [48, width - 48]) {
      ctx.beginPath()
      ctx.moveTo(x, height / 2 - 16)
      ctx.lineTo(x + 12, height / 2)
      ctx.lineTo(x, height / 2 + 16)
      ctx.lineTo(x - 12, height / 2)
      ctx.fill()
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const titleSize = subtitle ? height * 0.42 : height * 0.5
    ctx.font = `${titleSize}px "Rozha One", Georgia, serif`
    ctx.fillStyle = '#fbebd0'
    ctx.fillText(title, width / 2, subtitle ? height * 0.42 : height / 2, width - 140)
    if (subtitle) {
      ctx.font = `600 ${height * 0.17}px "Mukta", system-ui, sans-serif`
      ctx.fillStyle = '#f3c872'
      ctx.fillText(subtitle, width / 2, height * 0.76, width - 140)
    }
    texture.needsUpdate = true
  }

  draw()
  void FONTS_READY.then(draw)
  return texture
}

/**
 * A texture drawn with the 2D canvas API. Draws now and again once the web fonts are ready;
 * call `redraw(texture)` after changing whatever `draw` reads (e.g. a departures board).
 */
export function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, art?: HTMLImageElement) => void,
  /** Optional id of a generated PNG in public/art; the painted version shows until it loads. */
  art?: string,
) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  let picture: HTMLImageElement | undefined
  const run = () => {
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, width, height)
    if (picture) cover(ctx, picture, width, height)
    draw(ctx, width, height, picture)
    texture.needsUpdate = true
  }
  texture.userData.redraw = run
  run()
  void FONTS_READY.then(run)
  if (art)
    void artImage(art).then((img) => {
      if (!img) return
      picture = img
      run()
    })
  return texture
}

export function redraw(texture: THREE.Texture) {
  ;(texture.userData.redraw as (() => void) | undefined)?.()
}

export const DISPLAY_FONT = '"Rozha One", Georgia, serif'
export const BODY_FONT = '"Mukta", system-ui, sans-serif'

/** Plain painted label: one line of text on a coloured ground. */
export function makeLabelTexture({
  text,
  color = '#fbebd0',
  background = 'transparent',
  font = DISPLAY_FONT,
  width = 512,
  height = 128,
  align = 'center',
}: {
  text: string
  color?: string
  background?: string
  font?: string
  width?: number
  height?: number
  align?: CanvasTextAlign
}) {
  return canvasTexture(width, height, (ctx, w, h) => {
    if (background !== 'transparent') {
      ctx.fillStyle = background
      ctx.fillRect(0, 0, w, h)
    }
    ctx.fillStyle = color
    ctx.font = `${h * 0.62}px ${font}`
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    const x = align === 'left' ? h * 0.2 : align === 'right' ? w - h * 0.2 : w / 2
    ctx.fillText(text, x, h * 0.54, w - h * 0.3)
  })
}

export type PosterMotif = 'sun' | 'moon' | 'rocket' | 'crown' | 'heart' | 'wave' | 'stage' | 'bat' | 'mic' | 'train'

/** A film or event poster: gradient sky, a motif, a silhouette skyline, title, tagline and a credit line. */
export function makePosterTexture({
  title,
  tagline,
  credit,
  top,
  bottom,
  accent,
  motif,
  art,
}: {
  title: string
  tagline: string
  credit: string
  top: string
  bottom: string
  accent: string
  motif: PosterMotif
  /** Id of a generated photograph in public/art; it replaces the painted sky and motif. */
  art?: string
}) {
  return canvasTexture(512, 768, (ctx, w, h, picture) => {
    if (picture) {
      // The photograph is already laid down. Darken its foot so the lettering still reads.
      const shade = ctx.createLinearGradient(0, h * 0.52, 0, h)
      shade.addColorStop(0, 'rgba(14,6,2,0)')
      shade.addColorStop(0.45, 'rgba(14,6,2,0.72)')
      shade.addColorStop(1, 'rgba(14,6,2,0.94)')
      ctx.fillStyle = shade
      ctx.fillRect(0, h * 0.52, w, h * 0.48)
      poster(ctx, w, h, { title, tagline, credit, accent })
      return
    }
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, top)
    g.addColorStop(1, bottom)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)

    // Motif
    ctx.save()
    ctx.translate(w / 2, h * 0.36)
    ctx.fillStyle = accent
    ctx.strokeStyle = accent
    ctx.lineWidth = 10
    switch (motif) {
      case 'sun':
      case 'moon': {
        ctx.beginPath()
        ctx.arc(0, 0, 120, 0, Math.PI * 2)
        ctx.fill()
        if (motif === 'moon') {
          ctx.fillStyle = top
          ctx.beginPath()
          ctx.arc(45, -30, 110, 0, Math.PI * 2)
          ctx.fill()
        } else {
          for (let i = 0; i < 16; i++) {
            ctx.rotate(Math.PI / 8)
            ctx.fillRect(140, -5, 50, 10)
          }
        }
        break
      }
      case 'rocket': {
        ctx.rotate(-0.5)
        ctx.beginPath()
        ctx.moveTo(0, -150)
        ctx.quadraticCurveTo(55, -60, 45, 90)
        ctx.lineTo(-45, 90)
        ctx.quadraticCurveTo(-55, -60, 0, -150)
        ctx.fill()
        ctx.fillStyle = '#ffd27a'
        ctx.beginPath()
        ctx.moveTo(-30, 95)
        ctx.lineTo(0, 200)
        ctx.lineTo(30, 95)
        ctx.fill()
        ctx.fillStyle = top
        ctx.beginPath()
        ctx.arc(0, -40, 22, 0, Math.PI * 2)
        ctx.fill()
        break
      }
      case 'crown': {
        ctx.beginPath()
        ctx.moveTo(-130, 80)
        ctx.lineTo(-150, -70)
        ctx.lineTo(-70, 0)
        ctx.lineTo(0, -110)
        ctx.lineTo(70, 0)
        ctx.lineTo(150, -70)
        ctx.lineTo(130, 80)
        ctx.closePath()
        ctx.fill()
        break
      }
      case 'heart': {
        ctx.beginPath()
        ctx.moveTo(0, 110)
        ctx.bezierCurveTo(-180, -10, -90, -150, 0, -60)
        ctx.bezierCurveTo(90, -150, 180, -10, 0, 110)
        ctx.fill()
        break
      }
      case 'wave': {
        for (let k = 0; k < 4; k++) {
          ctx.beginPath()
          for (let x = -220; x <= 220; x += 10) ctx.lineTo(x, k * 40 - 40 + Math.sin(x / 30 + k) * 22)
          ctx.stroke()
        }
        break
      }
      case 'stage': {
        for (let i = -2; i <= 2; i++) {
          ctx.globalAlpha = 0.45
          ctx.beginPath()
          ctx.moveTo(i * 70, -160)
          ctx.lineTo(i * 70 - 70, 160)
          ctx.lineTo(i * 70 + 70, 160)
          ctx.fill()
        }
        ctx.globalAlpha = 1
        ctx.fillRect(-200, 150, 400, 26)
        break
      }
      case 'bat': {
        ctx.rotate(0.6)
        ctx.fillRect(-18, -170, 36, 250)
        ctx.fillRect(-9, 80, 18, 70)
        ctx.rotate(-0.6)
        ctx.fillStyle = '#f6efe0'
        ctx.beginPath()
        ctx.arc(110, 90, 30, 0, Math.PI * 2)
        ctx.fill()
        break
      }
      case 'mic': {
        ctx.beginPath()
        ctx.arc(0, -70, 70, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillRect(-14, 0, 28, 150)
        ctx.fillRect(-60, 150, 120, 16)
        break
      }
      case 'train': {
        ctx.fillRect(-180, -40, 360, 110)
        ctx.fillStyle = top
        for (let i = 0; i < 5; i++) ctx.fillRect(-160 + i * 68, -20, 44, 34)
        ctx.fillStyle = accent
        for (let i = 0; i < 6; i++) {
          ctx.beginPath()
          ctx.arc(-150 + i * 60, 85, 20, 0, Math.PI * 2)
          ctx.fill()
        }
        break
      }
    }
    ctx.restore()

    // Skyline of domes and towers
    ctx.fillStyle = 'rgba(20,8,4,0.85)'
    const base = h * 0.66
    ctx.fillRect(0, base, w, h - base)
    for (let x = 0; x < w; x += 64) {
      const bh = 30 + ((x * 37) % 70)
      ctx.fillRect(x, base - bh, 56, bh)
      if ((x / 64) % 3 === 1) {
        ctx.beginPath()
        ctx.arc(x + 28, base - bh, 26, Math.PI, 0)
        ctx.fill()
      }
    }

    poster(ctx, w, h, { title, tagline, credit, accent })
  }, art)
}

/** The lettering every poster carries, painted or photographed: title, tagline, credit, gold frame. */
function poster(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  { title, tagline, credit, accent }: { title: string; tagline: string; credit: string; accent: string },
) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fbebd0'
  ctx.font = `76px ${DISPLAY_FONT}`
  ctx.fillText(title, w / 2, h * 0.76, w - 40)
  ctx.fillStyle = accent
  ctx.font = `600 30px ${BODY_FONT}`
  ctx.fillText(tagline, w / 2, h * 0.85, w - 50)
  ctx.fillStyle = 'rgba(251,235,208,0.6)'
  ctx.font = `22px ${BODY_FONT}`
  ctx.fillText(credit, w / 2, h * 0.93, w - 50)
  ctx.strokeStyle = '#e7b45a'
  ctx.lineWidth = 8
  ctx.strokeRect(4, 4, w - 8, h - 8)
}
