// The whole visit to a 2D cinema hall: walk in, look over the seats, sit in one, see and hear
// the screen from there, then confirm it. Everything comes in through props, so the same hall
// works for any film, show, prices and set of sold seats.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useDeviceTier, useReducedMotion } from '../../hooks/useDeviceTier'
import { useTheatreAudio } from './audio/useTheatreAudio'
import { Director } from './camera/director'
import TheatreCanvas from './components/TheatreCanvas'
import { theatreLayout } from './config/theatreLayout'
import type { TheatreRuntime } from './context'
import { TheatreContext } from './context'
import { buildHall } from './lib/buildSeats'
import { createTheatreStore, TheatreStoreContext, useTheatre } from './store/theatreStore'
import type { Theatre2DProps } from './types'
import BookModal from './ui/BookModal'
import { Hint, Loader, SeatTip } from './ui/Hint'
import IntroModal from './ui/IntroModal'
import SeatControls from './ui/SeatControls'
import SeatInfoPanel from './ui/SeatInfoPanel'
import TierChips from './ui/TierChips'
import { formatOf } from './ui/format'
import './ui/theatre.css'

function Shell({ props, runtime }: { props: Theatre2DProps; runtime: TheatreRuntime }) {
  const seated = useTheatre((s) => s.mode === 'seated')
  const ready = useTheatre((s) => s.ready)
  const { director } = runtime
  const { movie, show } = props

  // Esc stands you up or closes the booking box; the arrow keys look around from the seat.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el?.closest('input, textarea, select, [data-own-keys]')) {
        if (e.key !== 'Escape') return
      }
      if (e.key === 'Escape') {
        if (director.store.get().intro) return
        director.escape()
        return
      }
      if (director.key(e.key)) e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [director])

  return (
    <div className={`t3 ${seated ? 'seated' : ''}`}>
      <div className="t3-stage">
        <TheatreCanvas runtime={runtime} store={director.store} trailerUrl={movie.trailerUrl} trailerInfo={{ title: movie.title, format: formatOf(show), certificate: movie.certificate }} />
      </div>
      <TierChips movie={movie} show={show} onExit={props.onExit} onUse2D={props.onUse2D} />
      <Hint />
      <SeatTip />
      <SeatInfoPanel />
      <SeatControls />
      <BookModal movie={movie} show={show} />
      <IntroModal movie={movie} show={show} onUse2D={props.onUse2D} />
      <Loader name={show.auditorium} ready={ready} />
    </div>
  )
}

export default function Theatre2DExperience(props: Theatre2DProps) {
  const layout = props.layout ?? theatreLayout
  // The seats sold when you came in. Seats sold while you look round are caught at booking.
  const [booked] = useState(() => new Set(props.bookedSeatIds))
  const hall = useMemo(() => buildHall(layout, booked), [layout, booked])
  const { classic, prime, recliner } = props.prices
  const prices = useMemo(() => ({ classic, prime, recliner }), [classic, prime, recliner])
  const [store] = useState(() => {
    const s = createTheatreStore()
    s.set({ hallName: props.show.auditorium })
    return s
  })
  const audio = useTheatreAudio(layout)
  const reduced = useReducedMotion()
  const tier = useDeviceTier()
  const quality = props.quality ?? (tier === 'mobile' ? 'low' : 'high')

  const confirm = useRef(props.onSeatConfirm)
  useEffect(() => {
    confirm.current = props.onSeatConfirm
  }, [props.onSeatConfirm])

  const director = useMemo(
    () => new Director({ layout, hall, prices, store, audio, reducedMotion: reduced, onSeatConfirm: (s) => confirm.current(s) }),
    [layout, hall, prices, store, audio, reduced],
  )
  useEffect(() => () => director.dispose(), [director])

  const runtime = useMemo<TheatreRuntime>(() => ({ director, quality }), [director, quality])
  return (
    <TheatreStoreContext.Provider value={store}>
      <TheatreContext.Provider value={runtime}>
        <Shell props={props} runtime={runtime} />
      </TheatreContext.Provider>
    </TheatreStoreContext.Provider>
  )
}
