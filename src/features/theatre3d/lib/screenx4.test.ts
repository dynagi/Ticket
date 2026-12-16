import { describe, expect, it } from 'vitest'
import { FORMAT_KEYS, FORMATS, formatKeyOf } from '../config/formats'
import { buildHall, onSideScreen } from './buildLayout'
import { seatMetrics } from './seatMetrics'
import { cueLevel } from './sideScreens'

// 4DX Screen against the reference: the 4DX hall with a wall-to-wall front screen and both side
// walls as screens from the front corners.
const hall = buildHall(FORMATS.screenx4)

describe('4DX Screen', () => {
  it('is the sixth format, after 4DX', () => {
    expect(FORMAT_KEYS).toEqual(['2d', '3d', 'imax', '4dx', 'screenx4', 'atmos'])
    expect(formatKeyOf('4DX Screen')).toBe('screenx4')
    expect(formatKeyOf('4DX')).toBe('4dx')
  })

  it('keeps the 4DX seats with its own prices, and a wall-to-wall screen', () => {
    const cfg = FORMATS.screenx4
    expect(hall.rows.map((r) => r.letter).join('')).toBe('ABCDEFGH')
    expect(hall.seats).toHaveLength(128)
    expect(cfg.tiers.map((t) => t.price)).toEqual([850, 980])
    expect(cfg.screen).toEqual({ width: 17.9, height: 7.46, centreY: 4.45, z: -10 })
    expect(cfg.screen.width).toBeCloseTo(2 * cfg.roomX, 0)
    expect(cfg.mask).toBe(false)
    expect(cfg.fx4 && cfg.screenx).toBe(true)
    expect(cfg.facts.at(-1)?.[0]).toBe('Side screens')
  })

  it('runs the side screens 11 m back from the front corners, as tall as the front screen', () => {
    const s = hall.sides!
    expect(s.z0).toBeCloseTo(-9.99)
    expect(s.length).toBe(11)
    expect(s.z1).toBeCloseTo(1.01)
    expect(s.y0).toBeCloseTo(0.72)
    expect(s.height).toBe(7.46)
    expect(buildHall(FORMATS['4dx']).sides).toBeNull()
  })

  it('lifts the wall speakers above the side screens', () => {
    const walls = hall.speakers.walls.filter((w) => w.side === -1)
    expect(walls.map((w) => w.at[2])).toEqual([-4, -0.6, 2.8].map((z) => expect.closeTo(z, 5)))
    for (const w of walls) expect(w.at[1]).toBeCloseTo(onSideScreen(hall.sides, w.at[2]) ? 7.85 : 6.1)
  })

  it('measures the side screens from your seat', () => {
    const front = hall.seats.find((s) => s.id === 'A1')!
    const back = hall.seats.find((s) => s.id === 'H16')!
    const a = seatMetrics(hall, front).sideScreens!
    expect(a.left).toBeCloseTo(9 - 0.05 + front.x)
    expect(a.right).toBeCloseTo(9 - 0.05 - front.x)
    expect(a.beside).toBe(true)
    expect(seatMetrics(hall, back).sideScreens!.beside).toBe(back.z + 0.12 < hall.sides!.z1 + 2)
    expect(seatMetrics(buildHall(FORMATS['4dx']), front).sideScreens).toBeNull()
  })

  it('fades the side walls in and out round each cue', () => {
    const cues = [{ from: 10, to: 20 }, { from: 30, to: 32, level: 0.5 }]
    expect(cueLevel(cues, 15)).toBe(1)
    expect(cueLevel(cues, 9.6)).toBeCloseTo(0.5)
    expect(cueLevel(cues, 20.4)).toBeCloseTo(0.5)
    expect(cueLevel(cues, 25)).toBe(0)
    expect(cueLevel(cues, 31)).toBe(0.5)
  })
})
