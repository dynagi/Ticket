// The camera's lens, fitted to the screen it is on.

/**
 * A camera's field of view is vertical, so on a phone held upright the same lens sees a sliver
 * left to right: the aircraft's wings, the counter beside you, the seat across the aisle all fall
 * off the edges. Below a 4:3 shape the lens widens until the picture is as wide as it would be at
 * 4:3, short of a fish-eye.
 */
export function fitFov(fov: number, aspect: number) {
  const NARROWEST = 0.75
  if (!(aspect > 0) || aspect >= NARROWEST) return fov
  const half = (fov * Math.PI) / 360
  const wide = (2 * Math.atan((Math.tan(half) * NARROWEST) / aspect) * 180) / Math.PI
  return Math.min(86, wide)
}
