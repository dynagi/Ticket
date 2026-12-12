import { ExternalLink, Play } from 'lucide-react'
import { useState } from 'react'
import type { Movie } from '../../data/cinema/types'
import Dialog from './Dialog'

interface Item {
  movie: Movie
  index: number
}

/** Plays trailers: our own clips directly, real films through YouTube (only once the visitor presses play). */
export default function TrailerDialog({ movies, onClose }: { movies: Movie[]; onClose: () => void }) {
  const list: Item[] = movies.flatMap((movie) => movie.trailers.map((_, index) => ({ movie, index })))
  const [at, setAt] = useState(0)
  const item = list[at]
  const trailer = item?.movie.trailers[item.index]
  const single = movies.length === 1

  return (
    <Dialog title={single ? `${movies[0].title} trailers` : 'Trailers'} wide onClose={onClose}>
      {!trailer ? (
        <p className="text-muted">There are no trailers to show yet.</p>
      ) : (
        <>
          <div className="aspect-video max-h-[52dvh] w-full overflow-hidden rounded-[20px] bg-navy">
            {trailer.youtubeId ? (
              <iframe
                key={trailer.id}
                title={`${item.movie.title}: ${trailer.title}`}
                src={`https://www.youtube-nocookie.com/embed/${trailer.youtubeId}?rel=0`}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                referrerPolicy="strict-origin-when-cross-origin"
                className="h-full w-full"
              />
            ) : (
              <video key={trailer.id} src={trailer.clipUrl ?? undefined} poster={item.movie.posterUrl} controls autoPlay muted loop playsInline className="h-full w-full object-contain" aria-label={`${item.movie.title}: ${trailer.title}`} />
            )}
          </div>
          <p className="mt-4 font-sora text-lg font-bold">
            {item.movie.title}: {trailer.title}
          </p>
          {trailer.youtubeId && (
            <a
              href={`https://www.youtube.com/watch?v=${trailer.youtubeId}`}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-grape-dark underline underline-offset-4"
            >
              Watch on YouTube <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          {list.length > 1 && (
            <ul className="mt-4 flex gap-3 overflow-x-auto p-1" aria-label="More trailers">
              {list.map(({ movie, index }, i) => (
                <li key={movie.trailers[index].id} className="shrink-0">
                  <button
                    type="button"
                    aria-current={i === at}
                    onClick={() => setAt(i)}
                    className="group relative block w-28 overflow-hidden rounded-2xl border-2 border-transparent text-left aria-[current=true]:border-grape"
                  >
                    <img src={movie.posterUrl} alt="" className="aspect-[2/3] w-full object-cover" loading="lazy" />
                    <span className="absolute left-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-sun text-navy">
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    </span>
                    <span className="block truncate px-2 py-1.5 text-sm font-medium">{single ? movie.trailers[index].title : movie.title}</span>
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
