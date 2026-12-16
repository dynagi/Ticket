import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { auraStore, waitAtCinemaDoor } from '../store/useAuraStore'
import { use3D, useBack } from './nav'
import { SCREENS } from './screens'
import Footer from './ui/Footer'
import TopBar from './ui/TopBar'
import { stage, useStage } from './world/stage'
import { stageOf } from './world/stageOf'

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } })

/** Shown over the plain background until the 3D scene has drawn, if that takes a moment. */
function SceneLoading() {
  const ready = useStage((s) => s.ready)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (ready) return setSlow(false)
    const t = window.setTimeout(() => setSlow(true), 700)
    return () => window.clearTimeout(t)
  }, [ready])
  return (
    <p role="status" className="pointer-events-none fixed inset-x-0 top-[42%] z-20 flex justify-center">
      {slow && !ready && (
        <span className="flex items-center gap-3 rounded-full border border-lav-2 bg-white px-5 py-3 font-semibold text-navy shadow-soft">
          <span aria-hidden="true" className="h-5 w-5 animate-spin rounded-full border-[3px] border-lav-2 border-t-grape" />
          Setting up the scene
        </span>
      )}
    </p>
  )
}

/** Everything under /cinema. The 3D lobby itself is drawn by the shared canvas behind this. */
export default function CinemaApp() {
  const { pathname } = useLocation()
  const inLobby = pathname.replace(/\/$/, '') === '/cinema'
  const threeD = use3D()
  // The seat step draws its own theatre, so it is an ordinary page to the shared canvas.
  const step = threeD ? stageOf(pathname) : null
  const kind = step === 'seats' ? null : step
  // Screens that float over the 3D picture and fill the window exactly.
  const floating = (inLobby && threeD) || kind === 'city' || kind === 'movies' || kind === 'theatres'
  const back = useBack()
  const latestBack = useRef(back)
  latestBack.current = back
  const root = useRef<HTMLDivElement>(null)

  useEffect(waitAtCinemaDoor, [])
  // The lobby and the 3D worlds lift the curtain themselves, once they are ready.
  useEffect(() => {
    if ((inLobby && threeD) || kind) return
    auraStore.set({ curtain: false })
    stage.set({ leaving: false })
  }, [inLobby, threeD, kind])

  // Esc goes one step back, unless a pop-up or a field used it first.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return
      latestBack.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Also when coming back: a film's page opens on its stage, not halfway down.
  useEffect(() => {
    const before = history.scrollRestoration
    history.scrollRestoration = 'manual'
    return () => void (history.scrollRestoration = before)
  }, [])

  // A new screen starts at the top, with the keyboard there too.
  useEffect(() => {
    window.scrollTo(0, 0)
    root.current?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <QueryClientProvider client={client}>
      <div
        ref={root}
        tabIndex={-1}
        className={`cinema ${kind === 'details' ? 'night' : ''} font-inter text-navy outline-none focus-visible:outline-none ${floating ? 'pointer-events-none fixed inset-0 z-10' : kind ? 'pointer-events-none relative z-10 [&>footer]:pointer-events-auto' : 'relative z-10 flex min-h-dvh flex-col bg-white [&>footer]:mt-auto'}`}
      >
        {(kind || (inLobby && threeD)) && <SceneLoading />}
        <TopBar overlay={floating} />
        <Routes>
          <Route path="/cinema">
            <Route index element={<SCREENS.Lobby />} />
            <Route path="city" element={<SCREENS.ChooseCity />} />
            <Route path=":city/movies" element={<SCREENS.Movies />} />
            <Route path=":city/movie/:movieId" element={<SCREENS.MovieDetails />} />
            <Route path=":city/movie/:movieId/theatres" element={<SCREENS.Theatres />} />
            <Route path=":city/movie/:movieId/show/:showId/seats" element={<SCREENS.Seats />} />
            <Route path="*" element={<Navigate to="/cinema/city" replace />} />
          </Route>
        </Routes>
        {!floating && <Footer />}
      </div>
    </QueryClientProvider>
  )
}
