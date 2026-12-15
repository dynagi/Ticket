// Where the camera rides while you walk the concourse: behind the traveller's shoulder, pulled in
// close whenever a wall or a counter is in the way of the full boom.

import { obstacles, standable } from './terminal'

/** How far behind the traveller the camera rides, how high, and the height it watches. */
export const BOOM = { back: 4.6, up: 2.5, aim: 1.5, low: 1.25 }
/** How far ahead of the traveller the camera is aimed, so the walk leads the frame. */
export const AHEAD = 2.4

export interface Chase {
  pos: [number, number, number]
  aim: [number, number, number]
  /** How much of the full boom was left after walls were taken into account. */
  reach: number
}

/**
 * The shot for a traveller standing at (x, z) facing `angle`, where 0 faces +z.
 * The boom shortens in steps until the camera stands somewhere a person could stand.
 */
export function chaseShot(x: number, z: number, angle: number, boxes = obstacles()): Chase {
  const backX = -Math.sin(angle)
  const backZ = -Math.cos(angle)
  // Shorten the boom until the camera stands somewhere a person could stand. Backed right into a
  // wall there may be nowhere at all, and then the camera sits over the traveller's own head.
  let reach = BOOM.back
  while (reach > 0 && !standable(x + backX * reach, z + backZ * reach, boxes)) reach -= 0.4
  if (reach < 0) reach = 0
  return {
    pos: [
      x + backX * reach,
      Math.max(BOOM.low, BOOM.up - (BOOM.back - reach) * 0.18),
      z + backZ * reach,
    ],
    aim: [x + Math.sin(angle) * AHEAD, BOOM.aim, z + Math.cos(angle) * AHEAD],
    reach,
  }
}
