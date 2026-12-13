// Pictures shown on screens in the welcome film. Change, add or remove lines to change the collage.

export interface Tile {
  /** A picture in public/. Cut-outs with a see-through background look best. */
  src: string
  /** Its panel on the screen, as shares of the screen's width and height: left, top, width, height. */
  at: [x: number, y: number, w: number, h: number]
  /** The panel's colour. */
  color: string
}

const sticker = (n: number) => `/assets/intro/movies/sticker-${n}.png`

/** The cinema screen, in the shot with the word "Movies". A picture that is missing is left out; with none at all, a sunset shows. */
export const MOVIE_SCREEN: Tile[] = [
  { src: sticker(1), at: [0, 0, 0.175, 1], color: '#ff4f8b' },
  { src: sticker(2), at: [0.175, 0, 0.175, 1], color: '#ffb629' },
  { src: sticker(5), at: [0.35, 0, 0.3, 0.48], color: '#19b5a5' },
  { src: sticker(6), at: [0.35, 0.48, 0.3, 0.52], color: '#7a45ff' },
  { src: sticker(3), at: [0.65, 0, 0.15, 1], color: '#ff7a3d' },
  { src: sticker(4), at: [0.8, 0, 0.2, 1], color: '#2f8cff' },
]

/** The same on an upright phone, where the screen is square. */
export const MOVIE_SCREEN_TALL: Tile[] = [
  { src: sticker(1), at: [0, 0, 0.34, 0.55], color: '#ff4f8b' },
  { src: sticker(2), at: [0.34, 0, 0.32, 0.55], color: '#ffb629' },
  { src: sticker(4), at: [0.66, 0, 0.34, 0.55], color: '#2f8cff' },
  { src: sticker(5), at: [0, 0.55, 0.37, 0.45], color: '#19b5a5' },
  { src: sticker(3), at: [0.37, 0.55, 0.26, 0.45], color: '#ff7a3d' },
  { src: sticker(6), at: [0.63, 0.55, 0.37, 0.45], color: '#7a45ff' },
]

/** The stage screen, in the shot with the words "Concerts and events". The band stands in front of the strip left free at the bottom. */
export const CONCERT_SCREEN: Tile[] = [{ src: sticker(5), at: [0, 0, 1, 0.8], color: '#ff2f92' }]
