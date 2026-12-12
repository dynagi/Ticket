import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router'

/** The step above a cinema address: what Back and Esc lead to. */
export function parentOf(pathname: string): string {
  const p = pathname.split('/').filter(Boolean).slice(1) // without "cinema"
  if (p.length === 0) return '/'
  if (p[0] === 'city') return '/cinema'
  const [city, , movie, next] = p
  if (p[1] === 'movies') return '/cinema/city'
  if (next === 'show') return `/cinema/${city}/movie/${movie}/theatres`
  if (next === 'theatres') return `/cinema/${city}/movie/${movie}`
  return `/cinema/${city}/movies`
}

/** Forward navigation that remembers where it came from, so Back can return with filters intact. */
export function useGo() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  return useCallback((to: string) => void navigate(to, { state: { from: pathname } }), [navigate, pathname])
}

/** One step up. Steps back through history when that leads to the same place, so date and filters survive. */
export function useBack() {
  const navigate = useNavigate()
  const { pathname, state } = useLocation()
  return useCallback(() => {
    const parent = parentOf(pathname)
    if ((state as { from?: string } | null)?.from === parent) void navigate(-1)
    else {
      // Opened from a link: a show's id starts with its date, so go back to that day.
      const day = /\/show\/(\d{4}-\d{2}-\d{2})\./.exec(pathname)?.[1]
      void navigate(day ? `${parent}?date=${day}` : parent, { replace: true })
    }
  }, [navigate, pathname, state])
}
