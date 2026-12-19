import { describe, expect, it } from 'vitest'
import { flightsOn } from './data/flights'
import { BAG_ALLOWANCE, bill, blocking, couponFits, emptyChoices, nextStep, overweight, reachable } from './journey'

const DAY = '2026-12-24'
const flight = flightsOn('BOM', 'DEL', DAY)[0]

describe('the airport journey', () => {
  it('has flights on a route, earliest first, and none to the same airport', () => {
    const all = flightsOn('BOM', 'DEL', DAY)
    expect(all.length).toBeGreaterThanOrEqual(4)
    expect(all.map((f) => f.departs)).toEqual([...all.map((f) => f.departs)].sort((a, b) => a - b))
    expect(flightsOn('BOM', 'BOM', DAY)).toEqual([])
  })

  it('opens counters in order', () => {
    const c = emptyChoices()
    expect(reachable('ticket', c)).toBe(true)
    expect(reachable('baggage', c)).toBe(false)
    const picked = { ...c, flight, seatRupees: flight.fare }
    expect(nextStep('ticket', picked)).toBe('baggage')
    expect(reachable('gate', picked)).toBe(false)
    expect(reachable('gate', { ...picked, paid: true })).toBe(true)
  })

  it('lets an overweight bag through as a charge, not a wall', () => {
    const heavy = { ...emptyChoices(), flight, seatRupees: flight.fare, bagKg: BAG_ALLOWANCE + 4 }
    expect(overweight(heavy)).toBe(4)
    expect(blocking('baggage', heavy)).not.toBeNull()
    expect(reachable('food', heavy)).toBe(true)
    expect(bill(heavy).lines.some((l) => l.label.startsWith('Excess'))).toBe(true)
  })

  it('applies a coupon only above its threshold', () => {
    const cheap = { ...emptyChoices(), flight, seatRupees: 1000 }
    expect(couponFits(cheap, 'AURA500').ok).toBe(false)
    expect(couponFits(cheap, 'NOPE').ok).toBe(false)
    const dear = { ...cheap, seatRupees: 9000, coupon: 'AURA500' }
    expect(couponFits(dear, 'AURA500').ok).toBe(true)
    expect(bill(dear).discount).toBe(500)
  })
})
