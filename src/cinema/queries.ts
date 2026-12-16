import { useQuery } from '@tanstack/react-query'
import { cinemaApi } from '../data/cinema/cinemaApi'

const still = { staleTime: Infinity }

export const useCities = () => useQuery({ queryKey: ['cities'], queryFn: () => cinemaApi.cities(), ...still })
export const useCity = (id: string) => useQuery({ queryKey: ['city', id], queryFn: () => cinemaApi.city(id), ...still })
export const useMovies = (cityId?: string) => useQuery({ queryKey: ['movies', cityId], queryFn: () => cinemaApi.movies(cityId), ...still })
export const useMovie = (id: string) => useQuery({ queryKey: ['movie', id], queryFn: () => cinemaApi.movie(id), ...still })
export const useTheatres = (cityId: string) => useQuery({ queryKey: ['theatres', cityId], queryFn: () => cinemaApi.theatres(cityId), ...still })
export const useShows = (cityId: string, movieId: string, date: string) =>
  useQuery({ queryKey: ['shows', cityId, movieId, date], queryFn: () => cinemaApi.shows(cityId, movieId, date), staleTime: 60_000 })
export const useShow = (cityId: string, movieId: string, showId: string) =>
  useQuery({ queryKey: ['show', cityId, movieId, showId], queryFn: () => cinemaApi.show(cityId, movieId, showId), ...still })
export const useBookedSeats = (cityId: string, movieId: string, showId: string) =>
  useQuery({ queryKey: ['booked', cityId, movieId, showId], queryFn: () => cinemaApi.bookedSeats(cityId, movieId, showId), staleTime: 30_000 })
