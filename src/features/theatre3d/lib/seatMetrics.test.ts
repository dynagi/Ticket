import { describe, expect, it } from 'vitest'
import { theatreLayout as L } from '../config/theatreLayout'
import { buildHall, seatBeside, seatNear, seatsAround } from './buildSeats'
import { arrivalGapMs, balanceText, bestSeat, clearanceLabel, eyeOf, fovLabel, seatMetrics, verdict } from './seatMetrics'

const hall = buildHall(L)
const byId = (id: string) => hall.seats.find((s) => s.id === id)!

describe('buildHall', () => {
  it('builds the reference hall: 12 rows, 228 seats', () => {
    expect(hall.rows.map((r) => r.letter).join('')).toBe('ABCDEFGHIJKL')
    expect(hall.seats).toHaveLength(228)
    expect(hall.seats.filter((s) => s.tier === 'recliner')).toHaveLength(24)
  })

  it('keeps the front rows nearly flat and steps the rest', () => {
    const ys = hall.rows.map((r) => r.y)
    expect(ys[1] - ys[0]).toBeCloseTo(0.12)
    expect(ys[4] - ys[3]).toBeCloseTo(0.45)
    expect(ys[10] - ys[9]).toBeCloseTo(0.5)
  })

  it('spaces rows by the mean of neighbouring pitches', () => {
    expect(hall.rows[1].z - hall.rows[0].z).toBeCloseTo(1.0)
    expect(hall.rows[4].z - hall.rows[3].z).toBeCloseTo(1.05)
    expect(hall.rows[10].z - hall.rows[9].z).toBeCloseTo(1.45)
  })

  it('centres every row and puts two aisles in it', () => {
    for (const r of hall.rows) {
      expect(r.x0).toBeCloseTo(-r.x1)
      expect(r.aisles).toHaveLength(2)
    }
  })

  it('marks booked seats and block edges', () => {
    const h = buildHall(L, new Set(['A1', 'F7']))
    expect(h.seats.filter((s) => s.booked).map((s) => s.id)).toEqual(['A1', 'F7'])
    expect(byId('A1').edge).toBe(true)
    expect(byId('A2').edge).toBe(false)
  })
})

describe('neighbours', () => {
  it('stops at aisles', () => {
    expect(seatBeside(hall, byId('A4'), 1)).toBeNull()
    expect(seatBeside(hall, byId('A5'), 1)?.id).toBe('A6')
  })

  it('finds the seat straight ahead, and nothing in front of row A', () => {
    const b = byId('B9')
    expect(seatNear(hall, 0, b.x)?.id).toBe('A9')
    expect(seatsAround(hall, byId('A9')).slice(6).every((s) => s === null)).toBe(true)
  })
})

describe('seatMetrics', () => {
  it('measures from the eye, 1.15 m above the seat', () => {
    const s = byId('A9')
    expect(eyeOf(L, s)[1]).toBeCloseTo(s.y + 1.15)
  })

  it('works out distance, screen angle and looking up from the geometry', () => {
    const s = byId('A9')
    const m = seatMetrics(L, hall, s)
    const d = s.z + 0.12 - L.screen.z
    expect(m.distance).toBeCloseTo(d)
    expect(m.fov).toBeCloseTo((2 * Math.atan(7.2 / d) * 180) / Math.PI)
    expect(m.lookUp).toBeGreaterThan(12)
    expect(m.clearance).toBeNull()
  })

  it('has middle seats nearly on the centre line', () => {
    const r = hall.rows[6]
    const mid = hall.seats.slice(r.first, r.last + 1).reduce((a, b) => (Math.abs(b.x) < Math.abs(a.x) ? b : a))
    expect(seatMetrics(L, hall, mid).offCentre).toBeLessThan(2)
  })

  it('sees over the head in front from the stepped rows', () => {
    const m = seatMetrics(L, hall, byId('H11'))
    expect(m.clearance).not.toBeNull()
    expect(m.clearance!).toBeGreaterThan(5)
  })

  it('scores the middle of the hall above the front corner', () => {
    expect(seatMetrics(L, hall, byId('H11')).score).toBeGreaterThan(seatMetrics(L, hall, byId('A1')).score)
  })

  it('keeps scores and sound in range', () => {
    for (const s of hall.seats) {
      const m = seatMetrics(L, hall, s)
      expect(m.score).toBeGreaterThanOrEqual(30)
      expect(m.score).toBeLessThanOrEqual(99)
      expect(m.sound).toBeGreaterThanOrEqual(20)
      expect(m.sound).toBeLessThanOrEqual(99)
    }
  })

  it('gives recliners the most legroom', () => {
    expect(seatMetrics(L, hall, byId('K5')).legroom).toBe(118)
    expect(seatMetrics(L, hall, byId('A5')).legroom).toBe(38)
  })
})

describe('bestSeat', () => {
  it('never picks a booked seat, and keeps to a tier when asked', () => {
    const top = bestSeat(L, hall, null)
    const h = buildHall(L, new Set([hall.seats[top].id]))
    const next = bestSeat(L, h, null)
    expect(next).not.toBe(top)
    expect(h.seats[next].booked).toBe(false)
    expect(hall.seats[bestSeat(L, hall, 'recliner')].tier).toBe('recliner')
  })

  it('returns -1 when every seat is gone', () => {
    const full = buildHall(L, new Set(hall.seats.map((s) => s.id)))
    expect(bestSeat(L, full, null)).toBe(-1)
  })
})

describe('labels', () => {
  it('works out the left and right arrival gap', () => {
    expect(arrivalGapMs(10, 13.43)).toBeCloseTo(10)
    expect(balanceText(8, 8.1)).toMatch(/^Centred/)
    expect(balanceText(7, 9)).toMatch(/left speaker is 2\.0 m closer/)
  })

  it('reads scores and angles in words', () => {
    expect(verdict(92)).toBe('One of the best seats in the house')
    expect(verdict(40)).toMatch(/close to the screen/)
    expect(fovLabel(40)).toBe('The ideal cinema range')
    expect(clearanceLabel(null)).toBe('No one sits in front of you')
  })
})
