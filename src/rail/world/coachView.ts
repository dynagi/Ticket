// Where the camera stands while a berth is being chosen: over the coach with its roof lifted off,
// or at the berth itself, looking at it and out of its window. Pure, so the framing can be checked.

import { COACH, type Berth } from '../data/coach'
import type { CoachView } from '../store'

export interface Shot {
  pos: [number, number, number]
  look: [number, number, number]
  fov: number
}

/**
 * The whole coach from above, side-on from the platform, so it runs across the picture from end to
 * end. The aim is a little past the middle, which puts the coach left of a panel on the right.
 */
export function aboveShot(): Shot {
  return { pos: [-9.5, 17.5, 2.6], look: [0.6, -0.4, 2.6], fov: 50 }
}

/**
 * At a berth. For a berth across the coach you stand in the aisle beside the bay and look at it
 * and the window beyond; for a side berth you stand across the aisle; for a seat you look over its
 * back, out of its own side of the coach.
 */
export function berthShot(b: Berth): Shot {
  const eye = Math.min(COACH.height - 0.3, b.y + 1.05)
  if (b.seat) {
    // Seats face the way the train goes, -z, so the shot comes from behind.
    return { pos: [b.x * 0.35, 1.5, b.z + 1.15], look: [b.side * 2.4, 0.9, b.z - 1.4], fov: 62 }
  }
  if (b.along) {
    return { pos: [-0.25, eye, b.z - 1.45], look: [1.8, b.y + 0.5, b.z + 0.5], fov: 64 }
  }
  // Which way the middle of the bay is from this berth: the facing stack is that way.
  const pitch = COACH.usable / (b.cabin ? 6 : 9)
  const bayMid = -COACH.usable / 2 + (b.bay + 0.5) * pitch
  const toward = Math.sign(bayMid - b.z) || 1
  // In first class you stand inside the cabin, not out in the corridor behind its wall.
  return { pos: [b.cabin ? 0.3 : 0.95, eye, b.z + toward * 0.95], look: [-1.8, b.y + 0.55, b.z + toward * 0.15], fov: 66 }
}

export function shotFor(view: CoachView, berth: Berth | null): Shot {
  return view === 'berth' && berth ? berthShot(berth) : aboveShot()
}
