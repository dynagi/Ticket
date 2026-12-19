import { describe, expect, it } from 'vitest'
import { bestBerth, coachPlan, layoutBerths, COACH } from './data/coach'
import { berthsPerCoach, CLASSES, fareFor, rakeOf, SERVICES, trainBy, trainsOn, type Layout } from './data/trains'
import { CSMT, DESTINATIONS, railKm, stationBy } from './data/stations'
import { bill, blocking, choose, emptyChoices, nextStep, reachable, STEPS } from './journey'

const DAY = '2026-12-24'

describe('trains', () => {
  it('every service runs from CSMT to a known station', () => {
    for (const s of SERVICES) {
      expect(stationBy(s.to)).not.toBeNull()
      expect(s.departs).toBeGreaterThanOrEqual(0)
      expect(s.departs).toBeLessThan(1440)
    }
  })

  it('is the same train every time for the same day', () => {
    expect(trainBy('22221', DAY)).toEqual(trainBy('22221', DAY))
  })

  it('lists trains earliest first and filters by destination', () => {
    const all = trainsOn(DAY)
    expect(all.map((t) => t.departs)).toEqual([...all.map((t) => t.departs)].sort((a, b) => a - b))
    expect(trainsOn(DAY, 'PUNE').every((t) => t.to === 'PUNE')).toBe(true)
    expect(trainsOn(DAY, 'PUNE').length).toBeGreaterThanOrEqual(3)
  })

  it('carries a coach of every class it sells, with unique coach numbers', () => {
    for (const s of SERVICES) {
      const rake = rakeOf(s)
      for (const k of s.classes) expect(rake.some((c) => c.klass === k)).toBe(true)
      const booked = rake.filter((c) => c.klass).map((c) => c.id)
      expect(new Set(booked).size).toBe(booked.length)
    }
  })

  it('charges more for a better class and a longer trip', () => {
    const raj = SERVICES.find((s) => s.number === '22221')!
    expect(fareFor(raj, '1A')).toBeGreaterThan(fareFor(raj, '2A'))
    expect(fareFor(raj, '2A')).toBeGreaterThan(fareFor(raj, '3A'))
    const pune = SERVICES.find((s) => s.number === '11007')!
    const goa = SERVICES.find((s) => s.number === '10103')!
    expect(fareFor(goa, '2A')).toBeGreaterThan(fareFor(pune, 'CC'))
  })

  it('measures rail distance a little longer than the crow flies', () => {
    const delhi = stationBy('NZM')!
    expect(railKm(delhi)).toBeGreaterThan(1300)
    expect(railKm(delhi)).toBeLessThan(1700)
    expect(DESTINATIONS.every((d) => d.code !== CSMT.code)).toBe(true)
  })
})

describe('coaches', () => {
  it('lays out exactly the berths a coach of each class holds, inside the coach', () => {
    for (const layout of ['cabins', 'bays6', 'bays8', 'chair5', 'chair4'] as Layout[]) {
      const { berths } = layoutBerths(layout)
      expect(berths.length).toBe(berthsPerCoach(layout))
      expect(new Set(berths.map((b) => b.n)).size).toBe(berths.length)
      for (const b of berths) {
        expect(Math.abs(b.x)).toBeLessThan(COACH.inner / 2)
        expect(Math.abs(b.z)).toBeLessThan(COACH.usable / 2)
      }
    }
  })

  it('numbers a sleeper bay the Indian Railways way', () => {
    const { berths } = layoutBerths('bays8')
    expect(berths.slice(0, 8).map((b) => b.kind)).toEqual(['LB', 'MB', 'UB', 'LB', 'MB', 'UB', 'SL', 'SU'])
  })

  it('fills a coach about as much as the class has left', () => {
    const t = trainBy('12137', DAY)!
    const coaches = t.rake.filter((c) => c.klass === 'SL')
    const free = coaches.reduce((n, c) => n + coachPlan(t, c.id)!.berths.filter((b) => !b.taken).length, 0)
    const left = t.left.SL ?? 0
    expect(Math.abs(free - left)).toBeLessThan(Math.max(25, left * 0.35))
  })

  it('offers the berth asked for when there is one free', () => {
    const t = trainBy('12809', DAY)!
    const plan = coachPlan(t, 'S3')!
    const lower = bestBerth(plan, 'LB')
    if (plan.berths.some((b) => b.kind === 'LB' && !b.taken)) expect(lower?.kind).toBe('LB')
    expect(lower?.taken).toBe(false)
  })

  it('has no plan for a coach nobody books', () => {
    const t = trainBy('12809', DAY)!
    expect(coachPlan(t, 'PC')).toBeNull()
  })
})

describe('the journey', () => {
  const train = trainBy('12123', DAY)!

  it('opens step by step', () => {
    let c = emptyChoices(DAY)
    expect(reachable('booking', c)).toBe(true)
    expect(reachable('chai', c)).toBe(false)
    c = choose(c, { to: 'PUNE', train, klass: 'CC' })
    expect(blocking('booking', c)).toBeNull()
    expect(nextStep('booking', c)).toBe('chai')
    expect(reachable('board', c)).toBe(false)
    c = { ...c, paid: true }
    expect(reachable('coach', c)).toBe(true)
    expect(blocking('coach', c)).toBe('Choose a berth')
    expect(nextStep('coach', { ...c, coach: 'C1', berth: 4 })).toBeNull()
    expect(STEPS[0]).toBe('forecourt')
  })

  it('charges GST on an AC fare and adds the snacks', () => {
    const c = { ...choose(emptyChoices(DAY), { train, klass: 'CC' }), snacks: ['chai', 'vadapav'] }
    const { lines, total } = bill(c)
    const fare = fareFor(train, 'CC', train.km)
    expect(lines.find((l) => l.label.startsWith('GST'))?.rupees).toBe(Math.round(fare * 0.05))
    expect(total).toBe(lines.reduce((n, l) => n + l.rupees, 0))
    expect(total).toBe(fare + Math.round(fare * 0.05) + 20 + 15 + 25)
  })

  it('charges no GST in sleeper', () => {
    const mail = trainBy('12809', DAY)!
    const { lines } = bill(choose(emptyChoices(DAY), { train: mail, klass: 'SL' }))
    expect(CLASSES.SL.ac).toBe(false)
    expect(lines.some((l) => l.label.startsWith('GST'))).toBe(false)
  })

  it('drops the ticket and berth when the trip changes', () => {
    const paid = { ...choose(emptyChoices(DAY), { to: 'PUNE', train, klass: 'CC' }), paid: true, coach: 'C2', berth: 10 }
    const moved = choose(paid, { day: '2026-12-25' })
    expect(moved.train).toBeNull()
    expect(moved.paid).toBe(false)
    expect(moved.berth).toBeNull()
    const other = choose(paid, { klass: 'EC' })
    expect(other.train).toBe(train)
    expect(other.klass).toBe('EC')
    expect(other.paid).toBe(false)
  })

  it('drops a class the new train does not carry', () => {
    const c = choose(emptyChoices(DAY), { train, klass: 'EC' })
    const deccan = trainBy('11007', DAY)!
    expect(choose(c, { train: deccan }).klass).toBeNull()
  })
})
