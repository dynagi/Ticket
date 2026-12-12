import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import type { City, Movie } from '../../data/cinema/types'
import { useCity, useMovie } from '../queries'
import { btn, NotHere } from './kit'

/** Gives a screen the city in its address, or says the city isn't known. */
export function InCity({ loading, children }: { loading: ReactNode; children: (city: City) => ReactNode }) {
  const { city = '' } = useParams()
  const { data, isPending } = useCity(city)
  if (isPending) return loading
  if (!data)
    return (
      <NotHere title="We’re not in that city yet">
        <p>Pick a city from the list to see what’s on.</p>
        <Link to="/cinema/city" className={`${btn.primary} mt-5`}>
          Choose a city
        </Link>
      </NotHere>
    )
  return children(data)
}

/** The same for screens about one film in one city. */
export function InMovie({ loading, children }: { loading: ReactNode; children: (city: City, movie: Movie) => ReactNode }) {
  const { movieId = '' } = useParams()
  const { data, isPending } = useMovie(movieId)
  return (
    <InCity loading={loading}>
      {(city) =>
        isPending ? (
          loading
        ) : data ? (
          children(city, data)
        ) : (
          <NotHere title="That film isn’t showing">
            <p>It may have left cinemas in {city.name}.</p>
            <Link to={`/cinema/${city.id}/movies`} className={`${btn.primary} mt-5`}>
              See what’s on
            </Link>
          </NotHere>
        )
      }
    </InCity>
  )
}
