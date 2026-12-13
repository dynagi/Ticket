import { ExternalLink, Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Movie } from '../../data/cinema/types'
import Dialog from './Dialog'
import { FilterPill } from './kit'

interface Item {
  movie: Movie
  index: number
}

/** YouTube's own player. Tells us when a trailer can't be played here (blocked in this country, removed, not embeddable). */
function YouTube({ id, title, starts, onBlocked }: { id: string; title: string; starts: boolean; onBlocked: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const blocked = useRef(onBlocked)
  blocked.current = onBlocked
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || typeof e.data !== 'string') return
      try {
        if ((JSON.parse(e.data) as { event?: string }).event === 'onError') blocked.current()
      } catch {
        // Not a player message.
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])
  return (
    <iframe
      ref={frame}
      title={title}
      src={`https://www.youtube-nocookie.com/embed/${id}?rel=0${starts ? '&autoplay=1' : ''}&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
      // The player only reports errors to a page that has said it is listening.
      onLoad={() => {
        const player = frame.current?.contentWindow
        player?.postMessage(JSON.stringify({ event: 'listening', id, channel: 'widget' }), 'https://www.youtube-nocookie.com')
        player?.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onError'], id, channel: 'widget' }), 'https://www.youtube-nocookie.com')
      }}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin"
      className="h-full w-full"
    />
  )
}

/** Plays trailers: our own clips directly, real films through YouTube (only once the visitor presses play). */
export default function TrailerDialog({ movies, stage = false, onClose }: { movies: Movie[]; /** On the big screen of the film's page. Pressing "Watch trailer" there was the play button, so it starts by itself. */ stage?: boolean; onClose: () => void }) {
  const list: Item[] = movies.flatMap((movie) => movie.trailers.map((_, index) => ({ movie, index })))
  const [at, setAt] = useState(0)
  const item = list[at]
  const trailer = item?.movie.trailers[item.index]
  const single = movies.length === 1
  const [blocked, setBlocked] = useState<number[]>([])
  // Move on to the next trailer that hasn't failed; when none is left, say so.
  const skip = () => {
    const failed = [...new Set([...blocked, at])]
    setBlocked(failed)
    const next = list.findIndex((_, i) => !failed.includes(i))
    if (next >= 0) setAt(next)
  }

  return (
    <Dialog title={single ? `${movies[0].title} trailers` : 'Trailers'} wide stage={stage} onClose={onClose}>
      {!trailer ? (
        <div className="flex items-center gap-5">
          {single && <img src={movies[0].posterUrl} alt="" className="w-28 shrink-0 rounded-2xl sm:w-36" />}
          <p className="text-muted">No official trailer has been released yet. It will appear here once the studio publishes one.</p>
        </div>
      ) : (
        <>
          <div className={`aspect-video w-full overflow-hidden bg-night ${stage ? 'motion-safe:animate-screen rounded-lg shadow-[0_0_120px_10px_rgba(150,110,255,0.45)]' : 'max-h-[52dvh] rounded-[20px]'}`}>
            {blocked.includes(at) ? (
              <div className="relative grid h-full place-items-center p-6 text-center">
                <img src={item.movie.backdropUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />
                <p role="status" className="relative max-w-md text-lg font-semibold text-white">This trailer can’t be played here. It may be blocked in your country or have been removed.</p>
              </div>
            ) : trailer.youtubeId ? (
              <YouTube key={trailer.id} id={trailer.youtubeId} starts={stage} title={`${item.movie.title}: ${trailer.title}`} onBlocked={skip} />
            ) : (
              <video key={trailer.id} src={trailer.clipUrl ?? undefined} poster={item.movie.posterUrl} controls autoPlay muted loop playsInline className="h-full w-full object-contain" aria-label={`${item.movie.title}: ${trailer.title}`} />
            )}
          </div>
          <p className={stage ? 'sr-only' : 'mt-4 font-sora text-lg font-bold'}>
            {item.movie.title}: {trailer.title}
          </p>
          {trailer.publisher && (
            <p className={stage ? 'sr-only' : 'mt-1 text-muted'}>
              Official {trailer.kind} from {trailer.publisher}
            </p>
          )}
          {trailer.youtubeId && (
            <a
              href={`https://www.youtube.com/watch?v=${trailer.youtubeId}`}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-link underline underline-offset-4"
            >
              Watch on YouTube <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          {single && list.length > 1 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="More trailers">
              {list.map(({ movie, index }, i) => (
                <li key={movie.trailers[index].id} className="max-w-full">
                  <FilterPill active={i === at} onClick={() => setAt(i)} disabled={blocked.includes(i)}>
                    <span className={`block max-w-[16rem] truncate ${blocked.includes(i) ? 'line-through' : ''}`}>{movie.trailers[index].title}</span>
                  </FilterPill>
                </li>
              ))}
            </ul>
          )}
          {!single && list.length > 1 && (
            <ul className="mt-4 flex gap-3 overflow-x-auto p-1" aria-label="More trailers">
              {list.map(({ movie, index }, i) => index === 0 && (
                <li key={movie.trailers[index].id} className="shrink-0">
                  <button
                    type="button"
                    aria-current={movie === item.movie}
                    onClick={() => setAt(i)}
                    className="group relative block w-28 overflow-hidden rounded-2xl border-2 border-transparent text-left aria-[current=true]:border-grape"
                  >
                    <img src={movie.posterUrl} alt="" className="aspect-[2/3] w-full object-cover" loading="lazy" />
                    <span className="absolute left-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-sun text-night">
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    </span>
                    <span className="block truncate px-2 py-1.5 text-sm font-medium">{movie.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Dialog>
  )
}
