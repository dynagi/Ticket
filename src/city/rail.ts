// The raised metro: one loop over Talkies Avenue, Royal Street, Station Avenue and Transit Street.

export const RAIL = { hx: 84, hz: 64, corner: 9, height: 12.6 }
const { hx, hz, corner } = RAIL
const ARC = (Math.PI / 2) * corner
/** East, south, west and north sides: where each starts, which way it runs, and its closing corner. */
const SIDES = [
  { x: hx, z: -(hz - corner), dx: 0, dz: 1, len: 2 * (hz - corner), cx: hx - corner, cz: hz - corner },
  { x: hx - corner, z: hz, dx: -1, dz: 0, len: 2 * (hx - corner), cx: -(hx - corner), cz: hz - corner },
  { x: -hx, z: hz - corner, dx: 0, dz: -1, len: 2 * (hz - corner), cx: -(hx - corner), cz: -(hz - corner) },
  { x: -(hx - corner), z: -hz, dx: 1, dz: 0, len: 2 * (hx - corner), cx: hx - corner, cz: -(hz - corner) },
]
export const RAIL_LENGTH = SIDES.reduce((s, e) => s + e.len + ARC, 0)

/** Point on the loop at distance s, written into `out`. yaw is the direction of travel (0 = +z). */
export function railAt(s: number, out: { x: number; z: number; yaw: number }) {
  let u = ((s % RAIL_LENGTH) + RAIL_LENGTH) % RAIL_LENGTH
  for (let k = 0; k < 4; k++) {
    const e = SIDES[k]
    const yaw = -(k * Math.PI) / 2
    if (u <= e.len) {
      out.x = e.x + e.dx * u
      out.z = e.z + e.dz * u
      out.yaw = yaw
      return out
    }
    u -= e.len
    if (u <= ARC || k === 3) {
      const a = u / corner
      out.x = e.cx + Math.cos(a + (k * Math.PI) / 2) * corner
      out.z = e.cz + Math.sin(a + (k * Math.PI) / 2) * corner
      out.yaw = yaw - a
      return out
    }
    u -= ARC
  }
  return out
}

/** Frames straddle the road, standing between the lamps and trees. */
export const RAIL_PILLARS: { position: [number, number, number]; rotationY: number }[] = []
for (const s of [1, -1]) {
  for (const z of [-46.25, -27.25, 17.75, 36.75]) RAIL_PILLARS.push({ position: [s * hx, 0, z], rotationY: 0 })
  for (const x of [-66.2, -46.8, -27.5, 17.8, 37.2, 56.5]) RAIL_PILLARS.push({ position: [x, 0, s * hz], rotationY: Math.PI / 2 })
}
