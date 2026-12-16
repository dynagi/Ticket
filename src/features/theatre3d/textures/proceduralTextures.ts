// Textures painted in code for the hall's realism layer, as in the reference: tufted upholstery,
// slatted diffuser panels, wood grain for the stage and doors, the projection booth seen through
// its window, and the soft contact shadow under each seat. All in sRGB; the caller frees them.

import { canvasTexture } from '../lib/textures'

/** Upholstery: a fine weave with deep tufting seams down the back and a seam across the seat. */
export const tuftTexture = (anisotropy?: number) =>
  canvasTexture(
    128,
    128,
    (g, w, h) => {
      g.fillStyle = '#eeeeee'
      g.fillRect(0, 0, w, h)
      for (let i = 0; i < 2500; i++) {
        g.fillStyle = `rgba(0,0,0,${Math.random() * 0.07})`
        g.fillRect(Math.random() * w, Math.random() * h, 1, 1)
      }
      for (let k = 1; k < 5; k++) {
        const x = (k * w) / 5
        const gr = g.createLinearGradient(x - 6, 0, x + 6, 0)
        gr.addColorStop(0, 'rgba(0,0,0,0)')
        gr.addColorStop(0.5, 'rgba(0,0,0,.4)')
        gr.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = gr
        g.fillRect(x - 6, 0, 12, h)
      }
      g.fillStyle = 'rgba(0,0,0,.3)'
      g.fillRect(0, h * 0.62, w, 3)
    },
    [1, 1],
    anisotropy,
  )

/** Acoustic diffuser: horizontal slats with a dark gap and a lit edge. */
export const slatTexture = (anisotropy?: number) =>
  canvasTexture(
    128,
    128,
    (g, w, h) => {
      g.fillStyle = '#d0d0d0'
      g.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 16) {
        g.fillStyle = 'rgba(0,0,0,.5)'
        g.fillRect(0, y, w, 3)
        g.fillStyle = 'rgba(255,255,255,.25)'
        g.fillRect(0, y + 3, w, 1)
      }
    },
    [1, 10],
    anisotropy,
  )

/** Warm wood with long grain lines, for the stage and the doors. */
export const woodTexture = (anisotropy?: number) =>
  canvasTexture(
    256,
    64,
    (g, w, h) => {
      g.fillStyle = '#6b4630'
      g.fillRect(0, 0, w, h)
      for (let i = 0; i < 60; i++) {
        g.strokeStyle = `rgba(${Math.random() < 0.5 ? '40,22,12' : '140,95,60'},${0.15 + Math.random() * 0.25})`
        g.lineWidth = 1 + Math.random() * 2
        g.beginPath()
        const y = Math.random() * h
        g.moveTo(0, y)
        g.bezierCurveTo(w * 0.3, y + Math.random() * 6 - 3, w * 0.6, y + Math.random() * 6 - 3, w, y + Math.random() * 4 - 2)
        g.stroke()
      }
    },
    [8, 1],
    anisotropy,
  )

/** The projection booth through its window: the projector body, its lamp, a blue status light. */
export const boothTexture = () =>
  canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#0b0d18'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#161b33'
    g.fillRect(0, h * 0.68, w, h * 0.32)
    g.fillStyle = '#262a38'
    g.fillRect(w * 0.2, h * 0.3, w * 0.56, h * 0.42)
    g.fillStyle = '#3d4256'
    g.fillRect(w * 0.2, h * 0.3, w * 0.56, 5)
    g.fillStyle = 'rgba(120,160,255,.35)'
    g.fillRect(w * 0.84, h * 0.2, 5, h * 0.45)
    const gr = g.createRadialGradient(w * 0.5, h * 0.52, 0, w * 0.5, h * 0.52, 34)
    gr.addColorStop(0, '#ffffff')
    gr.addColorStop(0.3, '#fff1d2')
    gr.addColorStop(1, 'rgba(255,240,200,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#555a6a'
    g.lineWidth = 6
    g.strokeRect(3, 3, w - 6, h - 6)
  })

/** A soft dark blot, for the contact shadow on the floor under each seat. */
export const contactShadowTexture = () =>
  canvasTexture(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31)
    gr.addColorStop(0, 'rgba(0,0,0,.8)')
    gr.addColorStop(0.6, 'rgba(0,0,0,.4)')
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 64, 64)
  })
