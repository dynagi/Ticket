import { useEffect, useRef } from 'react'
import type { IntroVideo } from './film'

/**
 * Plays a finished welcome video in place of the live 3D film. Nothing uses it until INTRO_VIDEO in
 * film.ts is filled in. If the file can't play, the closing card shows at once.
 */
export default function IntroVideoPlayer({ video, muted, onEnd }: { video: IntroVideo; muted: boolean; onEnd: () => void }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    // React doesn't keep the muted attribute in step, and browsers refuse to autoplay without it.
    el.muted = muted
    if (el.paused) void el.play().catch(onEnd)
  }, [muted, onEnd])
  return (
    <video ref={ref} className="absolute inset-0 h-full w-full bg-black object-cover" poster={video.poster} autoPlay muted playsInline preload="auto" onEnded={onEnd} onError={onEnd}>
      {video.webm && <source src={video.webm} type="video/webm" />}
      {video.mp4 && <source src={video.mp4} type="video/mp4" />}
      {video.captions && <track kind="captions" src={video.captions} srcLang="en" label="English" default />}
    </video>
  )
}
