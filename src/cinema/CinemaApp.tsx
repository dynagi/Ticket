import '@fontsource/sora/latin-600.css'
import '@fontsource/sora/latin-700.css'
import '@fontsource/sora/latin-800.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { auraStore, waitAtCinemaDoor } from '../store/useAuraStore'
import { useBack } from './nav'
import { SCREENS } from './screens'
import Footer from './ui/Footer'
import TopBar from './ui/TopBar'

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } })

/** Everything under /cinema. The 3D lobby itself is drawn by the shared canvas behind this. */
export default function CinemaApp() {
  const { pathname } = useLocation()
  const inLobby = pathname.replace(/\/$/, '') === '/cinema'
  const back = useBack()
  const latestBack = useRef(back)
  latestBack.current = back
  const root = useRef<HTMLDivElement>(null)

  useEffect(waitAtCinemaDoor, [])
  // The lobby lifts the curtain itself, once its 3D is ready.
  useEffect(() => {
    if (!inLobby) auraStore.set({ curtain: false })
  }, [inLobby])

  // Esc goes one step back, unless a pop-up or a field used it first.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return
      latestBack.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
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
        className={`cinema font-inter text-navy outline-none focus-visible:outline-none ${inLobby ? 'pointer-events-none fixed inset-0 z-10' : 'flex min-h-dvh flex-col bg-white [&>footer]:mt-auto'}`}
      >
        <TopBar overlay={inLobby} />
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
        {!inLobby && <Footer />}
      </div>
    </QueryClientProvider>
  )
}
