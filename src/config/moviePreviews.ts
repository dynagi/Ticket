// Which short preview video belongs to which film. This is the only file to edit when videos change.
// How to add them: public/assets/movies/README.md

export interface MoviePreview {
  /** The film's id in AURA, such as "dune-part-three-1170608", or just its TMDB number, "1170608". */
  movieId: string
  /** A 5 to 7 second MP4 in public/assets/movies/previews/. */
  video: string
  /** Optional: your own poster, from public/assets/movies/posters/. Without it the TMDB poster is used. */
  poster?: string
  /**
   * Optional: what to keep in view when a wide video is cropped to the poster's upright shape.
   * 0 is the left (or top) edge, 0.5 the middle, 1 the right (or bottom) edge.
   */
  focus?: [x: number, y: number]
}

/**
 * Each line reserves a file name for one film. Put that film's video in the folder under that name;
 * until you do, the film keeps its ordinary poster. To use a name for another film, change its movieId.
 */
export const MOVIE_PREVIEWS: MoviePreview[] = [
  { movieId: 'avengers-doomsday-1003596', video: '/assets/movies/previews/movie-01.mp4' },
  { movieId: 'the-hunger-games-sunrise-on-the-reaping-1300968', video: '/assets/movies/previews/movie-02.mp4' },
  { movieId: 'scene-1402181', video: '/assets/movies/previews/movie-03.mp4' },
  { movieId: 'dune-part-three-1170608', video: '/assets/movies/previews/movie-04.mp4' },
  { movieId: 'wildwood-791523', video: '/assets/movies/previews/movie-05.mp4' },
  { movieId: 'ramayana-rise-of-a-legend-656908', video: '/assets/movies/previews/movie-06.mp4' },
  { movieId: 'you-can-see-everything-1765072', video: '/assets/movies/previews/movie-07.mp4' },
  { movieId: 'ghost-soldier-1562642', video: '/assets/movies/previews/movie-08.mp4' },
  { movieId: 'jumanji-open-world-1260649', video: '/assets/movies/previews/movie-09.mp4' },
  { movieId: 'king-1145110', video: '/assets/movies/previews/movie-10.mp4' },
]
