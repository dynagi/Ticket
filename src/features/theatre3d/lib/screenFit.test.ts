import { describe, expect, it } from 'vitest'
import { findPicture, fitPicture, FULL, growPicture, settlePicture } from './screenFit'

/** A w×h frame, black except a lit band of rows [y0, y1). */
function band(w: number, h: number, y0: number, y1: number) {
  const px = new Uint8ClampedArray(w * h * 4)
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) px.set([180, 160, 140, 255], (y * w + x) * 4)
  return px
}

describe('findPicture', () => {
  it('finds scope bars baked into a 16:9 frame', () => {
    // 64×36 frame, picture rows 5..31 (a 2.39:1 band is 26.8 rows tall).
    const r = findPicture(band(64, 36, 5, 31), 64, 36) ?? FULL
    expect(r.y).toBeCloseTo(5 / 36)
    expect(r.h).toBeCloseTo(26 / 36)
    expect(r.w).toBe(1)
  })
  it('ignores an all-black frame, so a fade never decides the picture', () => {
    expect(findPicture(new Uint8ClampedArray(64 * 36 * 4), 64, 36)).toBeNull()
    expect(growPicture(null, null)).toBeNull()
  })
  it('keeps the largest area seen and ignores thin bars', () => {
    const g = growPicture({ x: 0, y: 0.2, w: 1, h: 0.5 }, { x: 0, y: 0.13, w: 1, h: 0.74 })
    expect(g?.y).toBeCloseTo(0.13)
    expect(settlePicture({ x: 0.01, y: 0.005, w: 0.98, h: 0.99 })).toEqual(FULL)
  })
})

describe('fitPicture', () => {
  const scope = { x: 0, y: 0.128, w: 1, h: 0.744 }
  it('crops a letterboxed 16:9 file to just its picture on a scope screen', () => {
    const f = fitPicture(scope, 16 / 9, 2.39, 0.12)
    expect(f.cropped).toBeLessThan(0.01)
    expect(f.scale[1]).toBeCloseTo(0.744, 2)
    expect(f.offset[1]).toBeCloseTo(0.128, 2)
  })
  it('opens a scope picture up to fill the tall IMAX screen', () => {
    const f = fitPicture(scope, 16 / 9, 1.9, 0.26)
    expect(f.barred).toBe(0)
    expect(f.cropped).toBeCloseTo(1 - 1.9 / 2.39, 2)
    expect(f.scale[0]).toBeLessThan(1)
  })
  it('shows bars rather than cutting too much', () => {
    const f = fitPicture(FULL, 16 / 9, 2.39, 0.12)
    expect(f.cropped).toBe(0)
    expect(f.barred).toBeGreaterThan(0.2)
    expect(f.scale[0]).toBeGreaterThan(1)
  })
})
