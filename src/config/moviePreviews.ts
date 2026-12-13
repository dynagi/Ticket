// Which short preview video belongs to which film. This is the only file to edit when videos change.
// How to add them: public/assets/movies/README.md

export interface MoviePreview {
  /** The film's id in AURA, such as "dune-part-three-1170608", or just its TMDB number, "1170608". */
  movieId: string
  /** An MP4 in public/assets/movies/previews/. */
  video: string
  /** Optional: your own poster, from public/assets/movies/posters/. Without it the TMDB poster is used. */
  poster?: string
  /**
   * Optional: what to keep in view when a wide video is cropped to the poster's upright shape.
   * 0 is the left (or top) edge, 0.5 the middle, 1 the right (or bottom) edge.
   */
  focus?: [x: number, y: number]
  /**
   * Optional: which parts to play, in seconds, so a long video can be used as it is. The parts play
   * one after another, then the poster shows for a moment before they start over. Aim for 8 to 12
   * seconds in all, and begin and end parts where the film itself cuts to another shot.
   */
  parts?: [from: number, to: number][]
  /**
   * Optional: where the picture is, for a video with black bars or captions. Left, top, width and
   * height, each from 0 to 1: [0, 0.2, 1, 0.5] uses the full width and the half that starts a fifth down.
   */
  frame?: [x: number, y: number, w: number, h: number]
  /**
   * Optional: how it plays on the big screen of the film's own page. `parts` replaces the parts above
   * there, and can run much longer. `height` says which band of an upright video the wide screen
   * shows: 0 is the top, 1 the bottom. Without it, a little above the middle, where faces usually are.
   */
  screen?: { parts?: [from: number, to: number][]; height?: number }
}

/**
 * Each line reserves a file name for one film. Put that film's video in the folder under that name;
 * until you do, the film has a teaser made from its TMDB pictures. To use a name for another film, change its movieId.
 */
export const MOVIE_PREVIEWS: MoviePreview[] = [
  { movieId: 'avengers-doomsday-1003596', video: '/assets/movies/previews/movie-01.mp4', parts: [[96.2, 101.3], [103, 107.6]], screen: { parts: [[0.3, 10.4], [28.7, 30.5], [54.9, 60.9], [71, 90.4], [93.9, 101.6], [104.3, 114]] } },
  { movieId: 'the-hunger-games-sunrise-on-the-reaping-1300968', video: '/assets/movies/previews/movie-02.mp4', parts: [[33.2, 36.2], [39.2, 46.4]], screen: { parts: [[0.7, 31.2], [32.7, 78.4], [87.9, 106.8], [114.2, 126.4]], height: 0.24 } },
  { movieId: 'scene-1402181', video: '/assets/movies/previews/movie-03.mp4', parts: [[0.6, 2.3], [5.2, 7.9], [11, 14.5]], frame: [0, 0.22, 1, 0.49] },
  { movieId: 'dune-part-three-1170608', video: '/assets/movies/previews/movie-04.mp4', parts: [[0.2, 9.6]] },
  { movieId: 'wildwood-791523', video: '/assets/movies/previews/movie-05.mp4', parts: [[6.2, 7], [13.45, 14.95], [1.4, 2.35]] },
  { movieId: 'ramayana-rise-of-a-legend-656908', video: '/assets/movies/previews/movie-06.mp4', parts: [[78.1, 80.6], [82.4, 85.3], [96.3, 99.5]], screen: { parts: [[9.9, 19.5], [20.3, 37.6], [38.7, 52.9], [53.5, 68.8], [71.5, 90.5], [91.9, 95.2], [96.3, 134.8], [138.3, 147.3]] } },
  { movieId: 'you-can-see-everything-1765072', video: '/assets/movies/previews/movie-07.mp4', parts: [[117.2, 128.4]], frame: [0, 0, 1, 0.65], screen: { parts: [[117.2, 125], [126.3, 128.4]] } },
  { movieId: 'ghost-soldier-1562642', video: '/assets/movies/previews/movie-08.mp4', parts: [[2.5, 11.6]], frame: [0.02, 0.31, 0.96, 0.38] },
  { movieId: 'jumanji-open-world-1260649', video: '/assets/movies/previews/movie-09.mp4', parts: [[4.7, 13]], frame: [0, 0.02, 1, 0.57] },
  { movieId: 'king-1145110', video: '/assets/movies/previews/movie-10.mp4', parts: [[30.9, 36.1], [53.2, 56.2]] },
]
