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

/**
 * Keeps a video to the chosen parts, over and over, and calls `onPicture` once the first wanted
 * picture is there, so nothing from outside the parts is seen. Returns a function that lets go.
 */
export function playParts(video: HTMLVideoElement, wanted: Part[] | undefined, onPicture: () => void) {
  let parts: Part[] = wanted ?? []
  let at = 0
  let shown = false
  let frame = 0
  const byFrame = 'requestVideoFrameCallback' in video

  const look = () => {
    if (video.seeking) return
    if (parts.length) {
      const now = video.currentTime
      const over = now >= parts[at][1] - 0.05
      if (over) at = (at + 1) % parts.length
      if (over || now < parts[at][0] - 0.3) {
        video.currentTime = parts[at][0]
        return
      }
    }
    if (shown) return
    shown = true
    onPicture()
  }
  const everyFrame = () => {
    frame = video.requestVideoFrameCallback(everyFrame)
    look()
  }
  const begin = () => {
    // Parts beyond the end of the file are ignored; with none left, the whole file plays.
    parts = parts.filter(([from, to]) => from < video.duration - 0.2 && to > from)
    if (parts.length) video.currentTime = parts[0][0]
  }

  if (video.readyState >= 1) begin()
  video.addEventListener('loadedmetadata', begin)
  // Four times a second everywhere, and on every frame where the browser can, so cuts are clean.
  video.addEventListener('timeupdate', look)
  if (byFrame) frame = video.requestVideoFrameCallback(everyFrame)
  return () => {
    video.removeEventListener('loadedmetadata', begin)
    video.removeEventListener('timeupdate', look)
    if (byFrame) video.cancelVideoFrameCallback(frame)
  }
}
