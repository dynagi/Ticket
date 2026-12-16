import { describe, expect, it } from 'vitest'
import { FORMAT_KEYS, FORMATS, formatConfig } from '../config/formats'
import { buildHall, motionBase, seatBeside, seatNear, seatsAround } from './buildLayout'

const halls = Object.fromEntries(FORMAT_KEYS.map((k) => [k, buildHall(FORMATS[k])]))

describe('buildHall, every format', () => {
  it.each([
    ['2d', 'ABCDEFGHIJKL', 228],
    ['3d', 'ABCDEFGHIJKL', 228],
    ['atmos', 'ABCDEFGHIJKL', 228],
    ['imax', 'ABCDEFGHIJKL', 300],
    ['4dx', 'ABCDEFGH', 128],
  ] as const)('%s has rows %s and %i seats', (k, letters, count) => {
    const h = halls[k]
    expect(h.rows.map((r) => r.letter).join('')).toBe(letters)
    expect(h.seats).toHaveLength(count)
  })

  it('steps each row by its tier’s rise and spaces rows by the mean pitch', () => {
    const h = halls['2d']
    const ys = h.rows.map((r) => r.y)
    expect(ys[1] - ys[0]).toBeCloseTo(0.12)
    expect(ys[4] - ys[3]).toBeCloseTo(0.45)
    expect(ys[10] - ys[9]).toBeCloseTo(0.5)
    expect(h.rows[4].z - h.rows[3].z).toBeCloseTo(1.05)
    const imax = halls.imax
    expect(imax.rows[5].y - imax.rows[4].y).toBeCloseTo(0.62)
    expect(imax.topY).toBeGreaterThan(6)
  })

  it('centres every row with an aisle between blocks', () => {
    for (const h of Object.values(halls))
      for (const r of h.rows) {
        expect(r.x0).toBeCloseTo(-r.x1)
        expect(r.aisles).toHaveLength(r.blocks.length - 1)
      }
  })

  it('raises 4DX seats 22 cm and groups them in bases of four', () => {
    const h = halls['4dx']
    expect(h.seats.every((s) => s.lift === 0.22)).toBe(true)
    expect(halls['2d'].seats.every((s) => s.lift === 0)).toBe(true)
    const s = h.seats.find((q) => q.id === 'C7')!
    expect(motionBase(h, s).map((q) => q.id)).toEqual(['C5', 'C6', 'C7', 'C8'])
  })

  it('puts two booth windows in the laser IMAX hall', () => {
    expect(halls.imax.booth.xs).toEqual([-0.9, 0.9])
    expect(halls['2d'].booth.xs).toEqual([0])
    expect(halls['2d'].booth.y).toBeCloseTo(8.26)
  })

  it('places speakers per format', () => {
    const n = (k: keyof typeof halls) => {
      const s = halls[k].speakers
      return [s.main.length, s.walls.length, s.rear.length, s.overhead.length]
    }
    expect(n('2d')).toEqual([4, 10, 4, 0])
    expect(n('imax')[0]).toBe(5)
    expect(n('imax')[3]).toBe(4)
    expect(n('atmos')).toEqual([4, 20, 5, 16])
    expect(n('4dx')).toEqual([4, 6, 4, 0])
  })

  it('marks booked seats and finds neighbours', () => {
    const h = buildHall(FORMATS['2d'], new Set(['F8']))
    expect(h.seats.find((s) => s.id === 'F8')!.booked).toBe(true)
    const f9 = h.seats.find((s) => s.id === 'F9')!
    expect(seatBeside(h, f9, -1)!.id).toBe('F8')
    expect(seatNear(h, f9.row - 1, f9.x)).not.toBeNull()
    expect(seatsAround(h, f9)[4]).toBe(f9)
  })

  it('lets the page override parts of a format', () => {
    expect(formatConfig('2d', { audi: 'Screen 7' }).audi).toBe('Screen 7')
    expect(formatConfig('2d').audi).toBe('Audi 3')
  })
})
