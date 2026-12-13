import files from 'virtual:movie-files'
import { MOVIE_PREVIEWS } from '../../config/moviePreviews'
import type { Movie } from './types'

const there = new Set(files)
/** The TMDB number at the end of an id, or the id itself when it has none. */
const number = (id: string) => /(\d+)$/.exec(id)?.[1] ?? id
const same = (a: string, b: string) => a === b || (/\d{3,}$/.test(a) && number(a) === number(b))

/**
 * Adds a film's own preview video (and poster, if one was supplied). A video comes from the list in
 * config/moviePreviews.ts, or from a file named after the film. Films without one get a teaser made
 * from their own pictures instead (cinema/clips.ts).
 */
export function withPreview(movie: Movie): Movie {
  const listed = MOVIE_PREVIEWS.find((p) => same(p.movieId, movie.id))
  const named = files.find((f) => {
    const name = /\/previews\/(.+)\.(mp4|webm)$/i.exec(f)?.[1]
    return name !== undefined && !/^movie-\d+$/i.test(name) && same(name, movie.id)
  })
  const video = listed && there.has(listed.video) ? listed.video : named
  const poster = listed?.poster && there.has(listed.poster) ? listed.poster : null
  if (!video && !poster) return movie
  return {
    ...movie,
    clipUrl: video ?? movie.clipUrl,
    clipFocus: listed?.focus,
    clipParts: listed?.parts,
    clipFrame: listed?.frame,
    screenClip: video ? { url: video, parts: listed?.screen?.parts ?? listed?.parts, frame: listed?.frame, focus: [0.5, listed?.screen?.height ?? 0.36] } : undefined,
    posterUrl: poster ?? movie.posterUrl,
  }
}
