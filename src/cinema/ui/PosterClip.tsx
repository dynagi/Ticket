import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Movie } from '../../data/cinema/types'
import { cropTo, playParts } from '../preview'

const layer = 'absolute inset-0 overflow-hidden transition-opacity duration-500'

/** The film's preview video, cut to its best few seconds and cropped to the poster. */
function Clip({ movie, onFail }: { movie: Movie; onFail: () => void }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [style, setStyle] = useState<CSSProperties | null>(null)
  const { clipParts, clipFrame, clipFocus } = movie
  useEffect(() => {
    const video = ref.current!
    return playParts(video, clipParts, () => {
      const box = video.parentElement!
      const c = cropTo(video.videoWidth, video.videoHeight, box.offsetWidth / box.offsetHeight, clipFrame, clipFocus)
      setStyle({ width: `${100 / c.w}%`, height: `${100 / c.h}%`, left: `${(-c.x / c.w) * 100}%`, top: `${(-c.y / c.h) * 100}%` })
    })
  }, [clipParts, clipFrame, clipFocus])
  return (
    <span className={`${layer} ${style ? 'opacity-100' : 'opacity-0'}`}>
      <video ref={ref} src={movie.clipUrl!} muted loop autoPlay playsInline onError={onFail} style={style ?? undefined} className="absolute h-full w-full max-w-none object-fill" />
    </span>
  )
}

/** A short teaser made from the film's own pictures: a slow camera, wandering light and dust. The 3D posters have the same one. */
function Teaser({ movie }: { movie: Movie }) {
  const [ready, setReady] = useState(false)
  const wide = 'absolute left-0 top-0 h-full w-auto max-w-none origin-[0_30%] opacity-0'
  return (
    <span className={`${layer} bg-navy ${ready ? 'opacity-100' : 'opacity-0'}`}>
      {ready && <img src={movie.posterUrl} alt="" className="absolute inset-0 h-full w-full animate-shot-poster object-cover" />}
      <img src={movie.backdropUrl} alt="" onLoad={() => setReady(true)} className={`${wide} ${ready ? 'animate-shot-across' : ''}`} />
      {ready && <img src={movie.backdropUrl} alt="" className={`${wide} animate-shot-closer`} />}
      <span className="teaser-light absolute -inset-1/2 animate-teaser-light mix-blend-screen" />
      <span className="teaser-dust absolute inset-x-0 -bottom-[60%] top-0 animate-teaser-dust" />
      <span className="absolute inset-0 shadow-[inset_0_0_70px_rgba(8,4,30,0.6)]" />
    </span>
  )
}

/** Lays a film's moving preview over its poster: its video if it has one that plays, otherwise its teaser. */
export default function PosterClip({ movie }: { movie: Movie }) {
  const [broken, setBroken] = useState<string | null>(null)
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
      {movie.clipUrl && movie.clipUrl !== broken ? <Clip movie={movie} onFail={() => setBroken(movie.clipUrl)} /> : <Teaser movie={movie} />}
    </span>
  )
}
