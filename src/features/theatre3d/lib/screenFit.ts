// How a trailer is put on each kind of screen, so a 2D, 3D, IMAX, 4DX and Dolby Atmos hall each
// show the same video differently, as real ones do.
//
// 1. Find the picture. Trailers often have black bars baked into a 16:9 file. `findPicture`
//    scans a small copy of a frame for rows and columns that are not black; `growPicture` keeps
//    the largest area seen over several frames, so a dark scene never trims the picture.
// 2. Fit the picture to the screen's shape (`fitPicture`). It fills the screen and crops what
//    sticks out, as long as the crop stays within the format's limit. Past that it shows the
//    whole picture with black bars on the screen instead. IMAX's tall 1.90:1 screen accepts a
//    deeper crop, so a scope picture opens up to fill it floor to ceiling.
// 3. Grade it for the screen (`SCREEN_LOOKS`): brightness, contrast, colour, black level and,
//    on a silver 3D screen, the brighter middle ("hotspot").

import type { FormatKey } from '../config/formats'

/** Part of a frame, each value from 0 to 1, measured from the top-left corner. */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 }

/** What a texture lookup needs: scale and offset of the screen's UVs (origin bottom-left). */
export interface Fit {
  scale: [number, number]
  offset: [number, number]
  /** Share of the picture cut off, 0 to 1. */
  cropped: number
  /** Share of the screen left black by bars, 0 to 1. */
  barred: number
}

export interface ScreenLook {
  /** A short name for the screen, shown in the seat panel. */
  name: string
  /** Overall light, 1 is as filmed. */
  gain: number
  /** Around mid grey; above 1 deepens shadows and lifts highlights. */
  contrast: number
  saturation: number
  /** Above 0 warmer, below 0 cooler. */
  warmth: number
  /** Raised blacks of a lamp projector on a matte screen, 0 for laser. */
  black: number
  /** Silver screen: brighter in the middle, darker at the edges. */
  hotspot: number
  /** How much of the picture may be cut to fill the screen, 0 to 1. */
  maxCrop: number
}

export const SCREEN_LOOKS: Record<FormatKey, ScreenLook> = {
  '2d': { name: 'Matte white, digital xenon', gain: 1, contrast: 1, saturation: 1, warmth: 0.25, black: 0.035, hotspot: 0, maxCrop: 0.12 },
  '3d': { name: 'Silver screen, polarised', gain: 1.02, contrast: 1.1, saturation: 0.9, warmth: -0.35, black: 0.02, hotspot: 0.45, maxCrop: 0.12 },
  imax: { name: 'IMAX laser, 1.90:1 expanded', gain: 1.12, contrast: 1.22, saturation: 1.12, warmth: 0, black: 0, hotspot: 0, maxCrop: 0.26 },
  '4dx': { name: 'High-gain screen, punchy colour', gain: 1.06, contrast: 1.15, saturation: 1.2, warmth: 0.35, black: 0.02, hotspot: 0.12, maxCrop: 0.12 },
  screenx4: { name: 'Wall-to-wall scope screen, punchy colour', gain: 1.06, contrast: 1.15, saturation: 1.2, warmth: 0.35, black: 0.02, hotspot: 0.08, maxCrop: 0.18 },
  atmos: { name: 'Deep-black screen', gain: 0.98, contrast: 1.14, saturation: 1.02, warmth: 0, black: 0.005, hotspot: 0, maxCrop: 0.12 },
}

/**
 * The picture inside a frame of `w` × `h` RGBA pixels: the rows and columns that are not black
 * bars. Null for a frame too dark to tell (a fade to black), which must not count.
 */
export function findPicture(px: Uint8ClampedArray, w: number, h: number): Rect | null {
  const lit = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b > 22
  const rowLit = new Array<number>(h).fill(0)
  const colLit = new Array<number>(w).fill(0)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      if (lit(px[i], px[i + 1], px[i + 2])) {
        rowLit[y]++
        colLit[x]++
      }
    }
  // A row counts as picture when a few of its pixels are lit (captions and logos are thin).
  const isRow = (y: number) => rowLit[y] >= Math.max(2, w * 0.04)
  const isCol = (x: number) => colLit[x] >= Math.max(2, h * 0.04)
  let top = 0
  while (top < h && !isRow(top)) top++
  if (top >= h) return null
  let bottom = h - 1
  while (bottom > top && !isRow(bottom)) bottom--
  // Side bars only when the picture runs top to bottom (pillarbox); otherwise dark edges of a
  // dim scene would be mistaken for bars.
  let left = 0
  let right = w - 1
  if (bottom - top + 1 >= h * 0.9) {
    while (left < w && !isCol(left)) left++
    while (right > left && !isCol(right)) right--
  }
  return { x: left / w, y: top / h, w: (right - left + 1) / w, h: (bottom - top + 1) / h }
}

/** The larger of two picture areas: what one frame reveals is kept for the next. */
export function growPicture(a: Rect | null, b: Rect | null): Rect | null {
  if (!a || !b) return a ?? b
  const x0 = Math.min(a.x, b.x)
  const y0 = Math.min(a.y, b.y)
  const x1 = Math.max(a.x + a.w, b.x + b.w)
  const y1 = Math.max(a.y + a.h, b.y + b.h)
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** Snaps a picture area to the whole frame when the bars are too thin to matter. */
export function settlePicture(r: Rect): Rect {
  const near = (v: number, to: number) => Math.abs(v - to) < 0.02
  const x = near(r.x, 0) ? 0 : r.x
  const y = near(r.y, 0) ? 0 : r.y
  const w = near(r.x + r.w, 1) ? 1 - x : r.x + r.w - x
  const h = near(r.y + r.h, 1) ? 1 - y : r.y + r.h - y
  return { x, y, w, h }
}

/**
 * Puts `picture` (part of a frame shaped `frameAspect`, width over height) on a screen shaped
 * `screenAspect`: fills the screen when that cuts at most `maxCrop` of the picture, otherwise
 * shows all of it with bars. The result maps the screen's UVs (bottom-left origin) into the frame.
 */
export function fitPicture(picture: Rect, frameAspect: number, screenAspect: number, maxCrop: number): Fit {
  const pa = (picture.w / picture.h) * frameAspect
  // Fill: the share of the picture kept along the long side.
  const keep = pa > screenAspect ? screenAspect / pa : pa / screenAspect
  const fill = 1 - keep <= maxCrop
  let sw = picture.w
  let sh = picture.h
  if (fill) {
    if (pa > screenAspect) sw = picture.w * keep
    else sh = picture.h * keep
  } else if (pa > screenAspect) sh = picture.h * (pa / screenAspect)
  else sw = picture.w * (screenAspect / pa)
  const cx = picture.x + picture.w / 2
  const cy = picture.y + picture.h / 2
  // UV v runs upwards, frame y downwards.
  return {
    scale: [sw, sh],
    offset: [cx - sw / 2, 1 - cy - sh / 2],
    cropped: fill ? 1 - keep : 0,
    barred: fill ? 0 : 1 - keep,
  }
}
