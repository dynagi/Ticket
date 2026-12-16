// When 4DX Screen's side walls show, for a real video: cues in seconds of the video.

/** A stretch of the film when the side walls show, in seconds of the front video. */
export interface SideScreenCue {
  from: number
  to: number
  /** How strongly they show, 0 to 1; 1 when left out. */
  level?: number
}

/** Seconds the walls take to fade in and out at either end of a cue. */
const FADE = 0.8

/** How strongly the walls show at `t`, from the cues. */
export function cueLevel(cues: readonly SideScreenCue[], t: number) {
  let lv = 0
  for (const c of cues) {
    if (t < c.from - FADE || t > c.to + FADE) continue
    const k = Math.max(0, Math.min(1, (t - c.from + FADE) / FADE, (c.to + FADE - t) / FADE))
    lv = Math.max(lv, k * (c.level ?? 1))
  }
  return lv
}
