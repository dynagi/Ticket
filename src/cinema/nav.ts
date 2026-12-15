import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { auraStore, useAura } from '../store/useAuraStore'
import { stage } from './world/stage'
import { stageOf } from './world/stageOf'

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

/** Are the cinema's 3D worlds showing, rather than plain pages? */
export const use3D = () => useAura((s) => s.has3D && !s.simple)
const in3D = () => auraStore.get().has3D && !auraStore.get().simple
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

let rescue = 0
/** Never leave the curtain down, whatever happens to the next world. */
export function dropCurtain() {
  auraStore.set({ curtain: true })
  window.clearTimeout(rescue)
  rescue = window.setTimeout(() => {
    stage.set({ leaving: false })
    auraStore.set({ curtain: false })
  }, 4000)
}

/** The lobby and a film's own stage are dark, so the cover between them and other worlds is too. */
const isDark = (path: string) => path.replace(/\/$/, '') === '/cinema' || stageOf(path) === 'details'

/** Forward with a camera move: push into the scene, a cover of light, and out into the next world. `hold` is how long the move plays first. */
export function useTravel() {
  const go = useGo()
  const { pathname } = useLocation()
  return useCallback(
    (to: string, hold = 330) => {
      if (!in3D() || calm()) return go(to)
      if (stage.get().leaving) return
      stage.set({ leaving: true })
      auraStore.set({ curtainDark: isDark(pathname) || isDark(to) })
      window.setTimeout(dropCurtain, hold)
      window.setTimeout(() => go(to), hold + 330)
    },
    [go, pathname],
  )
}

/** One step up. Steps back through history when that leads to the same place, so date and filters survive. */
export function useBack() {
  const navigate = useNavigate()
  const { pathname, state, search } = useLocation()
  return useCallback(() => {
    // In the lobby's one-poster view, Back leads to the trending films in the same hall: no camera move.
    if (pathname.replace(/\/$/, '') === '/cinema' && new URLSearchParams(search).has('film')) {
      if ((state as { from?: string } | null)?.from === '/cinema') void navigate(-1)
      else void navigate('/cinema', { replace: true })
      return
    }
    const parent = parentOf(pathname)
    const move = () => {
      if ((state as { from?: string } | null)?.from === parent) void navigate(-1)
      else {
        // Opened from a link: a show's id starts with its date, so go back to that day.
        const day = /\/show\/(\d{4}-\d{2}-\d{2})\./.exec(pathname)?.[1]
        void navigate(day ? `${parent}?date=${day}` : parent, { replace: true })
      }
    }
    if (!in3D() || calm() || !stageOf(parent)) return move()
    if (stage.get().leaving) return
    stage.set({ leaving: true })
    auraStore.set({ curtainDark: isDark(pathname) || isDark(parent) })
    dropCurtain()
    window.setTimeout(move, 300)
  }, [navigate, pathname, state, search])
}
