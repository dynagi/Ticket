// The flight from one city to the next round the ring: how long it takes, and where it has got to.
// Written by the ring (CityWorld), read by everything that rides along with it.

/** Radius of the ring of islands. */
export const RING = 9.2

/** Seconds for a flight: a neighbour takes the shortest, a city across the ring longer. */
export const flightTime = (steps: number) => Math.min(3.8, 2.6 + 0.3 * Math.max(0, Math.abs(steps) - 1))

/** The shortest number of places round a ring of n from one city to another; negative goes back. */
export function stepsBetween(from: number, to: number, n: number) {
  if (n < 1) return 0
  let d = (((to - from) % n) + n) % n
  if (d > n / 2) d -= n
  return d
}

/** The flight now. `p` runs 0 to 1; `lift` is how high the camera has climbed (0 on the ground, 1 at the top). */
export const flight = {
  on: false,
  /** Counts flights, so riders know a new one has begun. */
  id: 0,
  p: 0,
  lift: 0,
  /** Which way the islands move across the screen: 1 to the right, -1 to the left. */
  dir: 1 as 1 | -1,
  from: 0,
  to: 0,
  steps: 0,
  /** The ring's size, for working out where the islands are. */
  n: 1,
}

/** Climb in the first quarter, cruise, come down in the last. */
export const liftAt = (p: number) => {
  const s = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  return s(0, 0.22, p) * (1 - s(0.76, 1, p))
}
