// What a film's preview shows: which seconds of its video, and which area of the picture. Used by
// the 3D posters (clips.ts) and the plain ones (ui/PosterClip.tsx).

/** Seconds, from and to. */
export type Part = [from: number, to: number]
/** Left, top, width and height, each 0 to 1. */
export type Frame = [x: number, y: number, w: number, h: number]

/** The area of a picture that fills a box of the given shape (width over height), keeping `focus` in view. */
export function cropTo(width: number, height: number, box: number, frame: Frame = [0, 0, 1, 1], focus: [number, number] = [0.5, 0.5]) {
  const [fx, fy, fw, fh] = frame
  const ratio = (fw * width) / Math.max(1, fh * height) / box
  const w = fw * Math.min(1, 1 / ratio)
  const h = fh * Math.min(1, ratio)
  return { x: fx + (fw - w) * focus[0], y: fy + (fh - h) * focus[1], w, h }
}

export interface Screen {
  /** Show the moving picture, or let the poster come back. Whoever draws it does the dissolve. */
  show: (on: boolean) => void
  /** Keep a copy of the picture on show now. It covers the moment the browser needs to find the next part. */
  freeze: () => void
  /** How much of that copy to show over the video: 1 all of it, 0 none. It dissolves into the new part. */
  hold: (amount: number) => void
  /** May it play now? Asked after each rest. */
  may: () => boolean
}

/** Seconds: the dissolve from one part into the next, the start of the closing dissolve, and the poster's turn between rounds. */
const MELT = 0.5
const CLOSE = 0.6
const REST = 2.4

/**
 * Plays the chosen parts of a video, then rests on the poster for a moment before starting over.
 * Nothing from outside the parts is ever shown. Returns a function that lets go of the video.
 */
export function playParts(video: HTMLVideoElement, wanted: Part[] | undefined, screen: Screen) {
  let parts: Part[] = []
  let at = 0
  let shown = false
  let resting = 0
  let frame = 0
  const byFrame = 'requestVideoFrameCallback' in video
  const show = (on: boolean) => {
    if (on !== shown) screen.show((shown = on))
  }

  const look = () => {
    if (video.seeking || resting || !parts.length) return
    const now = video.currentTime
    const [from, to] = parts[at]
    const last = at === parts.length - 1
    if (now >= to - 0.05) {
      if (last) return rest()
      at++
      screen.freeze()
      screen.hold(1)
      video.currentTime = parts[at][0]
      return
    }
    if (now < from - 0.3) {
      video.currentTime = from
      return
    }
    screen.hold(at > 0 ? Math.min(1, Math.max(0, 1 - (now - from) / MELT)) : 0)
    show(!last || now < to - CLOSE)
  }
  const rest = () => {
    show(false)
    video.pause()
    at = 0
    resting = window.setTimeout(() => {
      resting = 0
      screen.hold(0)
      video.currentTime = parts[0][0]
      if (screen.may()) video.play().catch(() => undefined)
    }, REST * 1000)
  }
  const everyFrame = () => {
    frame = video.requestVideoFrameCallback(everyFrame)
    look()
  }
  const begin = () => {
    // Parts beyond the end of the file are ignored; with none left, the whole file plays.
    parts = (wanted ?? []).filter(([from, to]) => from < video.duration - 0.2 && to > from)
    if (!parts.length) parts = [[0, video.duration]]
    if (parts[0][0] > 0) video.currentTime = parts[0][0]
  }

  if (video.readyState >= 1) begin()
  video.addEventListener('loadedmetadata', begin)
  // Four times a second everywhere, and on every frame where the browser can, so cuts are clean.
  video.addEventListener('timeupdate', look)
  if (byFrame) frame = video.requestVideoFrameCallback(everyFrame)
  return () => {
    window.clearTimeout(resting)
    video.removeEventListener('loadedmetadata', begin)
    video.removeEventListener('timeupdate', look)
    if (byFrame) video.cancelVideoFrameCallback(frame)
  }
}
