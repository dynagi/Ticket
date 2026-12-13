// How the cinema lobby presents its films, one poster at a time.

export const LOBBY = {
  /** Move on to the next film by itself. Visitors can switch this in the lobby's menu. */
  autoChange: true,
  /** How long each film stays. Long enough for its entrance and one full round of its preview. */
  secondsPerFilm: 18,
  /** After the visitor does anything at all, wait this long before moving on by itself again. */
  secondsAfterTouch: 30,
}
