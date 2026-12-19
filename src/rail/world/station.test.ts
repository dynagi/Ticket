import { describe, expect, it } from 'vitest'
import { trainBy, SERVICES } from '../data/trains'
import { choose, emptyChoices, STEPS } from '../journey'
import { coachFor, doorOf, ENTRANCE, islandOf, obstacles, PLATFORM, placeNear, routeTo, spotFor, standable, TRACKS } from './station'

const DAY = '2026-12-24'
const boxes = obstacles()

/** Every point along a route, half a metre apart, is somewhere a person can stand. */
function walkable(points: { x: number; z: number }[]) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5))
    for (let k = 0; k <= n; k++) {
      const x = a.x + ((b.x - a.x) * k) / n
      const z = a.z + ((b.z - a.z) * k) / n
      if (!standable(x, z, boxes)) return `blocked at ${x.toFixed(1)}, ${z.toFixed(1)} on leg ${i}`
    }
  }
  return null
}

describe('the station plan', () => {
  it('lets the visitor stand at the gates and at every place', () => {
    expect(standable(ENTRANCE.x, ENTRANCE.z, boxes)).toBe(true)
    const c = choose(emptyChoices(DAY), { train: trainBy('22221', DAY)!, klass: '3A' })
    for (const step of STEPS) {
      if (step === 'coach') continue
      const spot = spotFor(step, c)!
      expect(spot, step).not.toBeNull()
      expect(standable(spot.x, spot.z, boxes), step).toBe(true)
    }
  })

  it('walks every route between every pair of places without going through anything', () => {
    for (const s of SERVICES) {
      const train = trainBy(s.number, DAY)!
      for (const klass of s.classes) {
        const c = choose(emptyChoices(DAY), { train, klass })
        const spots = [ENTRANCE, ...STEPS.filter((x) => x !== 'coach').map((x) => spotFor(x, c)!)]
        for (const from of spots) {
          for (const to of STEPS) {
            if (to === 'coach') continue
            const route = routeTo(from, to, c)
            expect(route.length, `${s.number} ${klass} to ${to}`).toBeGreaterThan(0)
            expect(walkable(route), `${s.number} ${klass} from ${from.x},${from.z} to ${to}`).toBeNull()
          }
        }
      }
    }
  })

  it('puts the coach door on the platform, beside the right track', () => {
    for (const s of SERVICES) {
      const train = trainBy(s.number, DAY)!
      const coach = coachFor({ train, klass: s.classes[0], coach: null })!
      const door = doorOf(train, coach)
      const { centre } = islandOf(train.platform)
      expect(Math.abs(door.x - centre)).toBeLessThan(PLATFORM.half)
      expect(Math.sign(TRACKS[train.platform] - centre)).toBe(door.side)
      expect(door.z).toBeLessThan(PLATFORM.from)
      expect(door.z).toBeGreaterThan(PLATFORM.from - PLATFORM.length)
      expect(placeNear(door.x, door.z, { train, klass: s.classes[0], coach })).toBe('platform')
    }
  })
})
