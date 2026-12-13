import type * as THREE from 'three'
import type { Tile } from '../config/introScreens'
import { FONTS_READY } from '../scene/signage'

const load = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const img = new Image()
    img.onload = () => done(img)
    img.onerror = () => done(null)
    img.src = src
  })

/**
 * Draws pictures side by side over a canvas texture, each whole in its own coloured panel with rays
 * behind it. Keeps what was there when none of them can be loaded. Returns a function that calls it off.
 */
export function drawCollage(texture: THREE.CanvasTexture, tiles: Tile[], done?: () => void) {
  let on = true
  // The texture repaints itself when the fonts are in: wait, or that would paint over the pictures.
  const images = Promise.all(tiles.map((t) => load(t.src)))
  void FONTS_READY.then(() => images).then((images) => {
    if (!on || !images.some(Boolean)) return
    const canvas = texture.image as HTMLCanvasElement
    const g = canvas.getContext('2d')!
    const { width: W, height: H } = canvas
    tiles.forEach(({ at, color }, i) => {
      const [x, y, w, h] = [at[0] * W, at[1] * H, at[2] * W, at[3] * H]
      g.save()
      g.beginPath()
      g.rect(x, y, w, h)
      g.clip()
      g.fillStyle = color
      g.fillRect(x, y, w, h)
      // Rays from the middle of the panel.
      g.fillStyle = 'rgba(255,255,255,0.16)'
      const [cx, cy, r] = [x + w / 2, y + h / 2, w + h]
      for (let a = 0; a < 12; a++) {
        g.beginPath()
        g.moveTo(cx, cy)
        g.arc(cx, cy, r, (a / 6) * Math.PI, ((a + 0.5) / 6) * Math.PI)
        g.fill()
      }
      const img = images[i]
      if (img) {
        const k = Math.min((w * 0.95) / img.width, (h * 0.93) / img.height)
        g.shadowColor = 'rgba(20,0,50,0.45)'
        g.shadowBlur = H * 0.025
        g.shadowOffsetY = H * 0.01
        g.imageSmoothingQuality = 'high'
        g.drawImage(img, cx - (img.width * k) / 2, cy - (img.height * k) / 2, img.width * k, img.height * k)
      }
      g.restore()
      g.strokeStyle = '#1a0a3a'
      g.lineWidth = H * 0.012
      g.strokeRect(x, y, w, h)
    })
    texture.needsUpdate = true
    done?.()
  })
  return () => {
    on = false
  }
}
