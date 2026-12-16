import { describe, expect, it } from 'vitest'
import { FORMAT_KEYS, FORMATS } from '../config/formats'
import { buildHall } from './buildLayout'
import { arrivalGapMs, balanceText, bestSeat, clearanceLabel, eyeOf, fovLabel, seatMetrics, verdict } from './seatMetrics'

const hall = (k: keyof typeof FORMATS) => buildHall(FORMATS[k])

describe('seatMetrics', () => {
  it('measures a 2D seat as the reference does', () => {
    const h = hall('2d')
    const s = h.seats.find((q) => q.id === 'H11')!
    const m = seatMetrics(h, s)
    expect(m.eye[2]).toBeCloseTo(s.z + 0.12)
    expect(m.distance).toBeCloseTo(s.z + 0.12 + 13)
    expect(m.fov).toBeGreaterThan(33)
    expect(m.offCentre).toBeLessThan(2)
    expect(m.nearestOverhead).toBeNull()
    expect(m.main).toHaveLength(4)
    expect(m.legroom).toBe(48)
  })

  it('counts the 4DX lift in eye height and in the head in front', () => {
    const h = hall('4dx')
    const s = h.seats.find((q) => q.id === 'D8')!
    expect(eyeOf(s)[1]).toBeCloseTo(s.y + 0.22 + 1.15)
    expect(seatMetrics(h, s).clearance).not.toBeNull()
  })

  it('gives IMAX’s steep rake a clear view and overhead speakers', () => {
    const h = hall('imax')
    for (const s of h.seats.filter((q) => q.row >= 4)) expect(seatMetrics(h, s).clearance!).toBeGreaterThan(5)
    expect(seatMetrics(h, h.seats[100]).nearestOverhead).not.toBeNull()
  })

  it.each(FORMAT_KEYS)('picks a free, central best seat in %s', (k) => {
    const h = hall(k)
    const i = bestSeat(h, null)
    expect(i).toBeGreaterThanOrEqual(0)
    const s = h.seats[i]
    expect(s.booked).toBe(false)
    expect(Math.abs(s.x)).toBeLessThan(2.5)
    expect(seatMetrics(h, s).score).toBeGreaterThan(80)
    const t = h.cfg.tiers[0].key
    expect(h.seats[bestSeat(h, t)].tier).toBe(t)
  })

  it('skips booked seats and says when none are left', () => {
    const h = hall('4dx')
    const all = buildHall(FORMATS['4dx'], new Set(h.seats.map((s) => s.id)))
    expect(bestSeat(all, null)).toBe(-1)
  })

  it('writes the labels', () => {
    expect(verdict(95)).toBe('One of the best seats in the house')
    expect(verdict(40)).toMatch(/Very close/)
    expect(fovLabel(70, FORMATS.imax)).toBe('IMAX sweet range')
    expect(fovLabel(43, FORMATS['2d'])).toBe('The ideal cinema range')
    expect(fovLabel(80, FORMATS['2d'])).toMatch(/Very close/)
    expect(clearanceLabel(null)).toBe('No one sits in front of you')
    expect(balanceText(10, 10.1)).toMatch(/^Centred/)
    expect(arrivalGapMs(10, 13.43)).toBeCloseTo(10)
  })
})
