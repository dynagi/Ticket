import { useEffect, useState } from 'react'
import { cinemaApi } from '../../../data/cinema/cinemaApi'
import type { Movie } from '../../../data/cinema/types'

/** The films on the cinema's screens and posters: those with a preview video first, then the most talked about. */
export function useFilms() {
  const [films, setFilms] = useState<Movie[]>([])
  useEffect(() => {
    let on = true
    cinemaApi
      .movies()
      .then((all) => on && setFilms([...all].sort((a, b) => Number(Boolean(b.clipUrl)) - Number(Boolean(a.clipUrl)) || b.popularity - a.popularity).slice(0, 10)))
      .catch(() => undefined)
    return () => {
      on = false
    }
  }, [])
  return films
}
