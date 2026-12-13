/** Where the welcome film wants the camera. Written by the director each frame, read by the camera rig. */
export const cine = {
  on: false,
  pos: [0, 120, 260] as [number, number, number],
  look: [0, 0, 0] as [number, number, number],
  fov: 50,
  /** Seconds into the film, for the words laid over it. */
  time: 0,
  /** Brightness and place of the light an indoor shot needs; none by default. */
  lamp: 0,
  lampAt: [0, 0, 0] as [number, number, number],
  /** Set while the cinema hall under the multiplex is in shot. */
  hall: false,
  /** How busy the fireworks are, 0–1. */
  fireworks: 0,
  /** Distance in metres the lens is focused at, and how strong the blur is. */
  focus: 60,
  blur: 0,
}
