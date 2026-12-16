// The whole visit to a cinema hall in any of five formats (2D, RealD 3D, IMAX, 4DX, Dolby
// Atmos): walk in, look over the seats, sit in one, see and hear the screen and the format's
// effects from there, then confirm it. Everything comes in through props, so the same theatre
// works for any film, show, prices and set of sold seats.
//
// Switching format rebuilds the hall: the inner theatre is keyed by format, so the old canvas,
// director, audio and every GPU resource are disposed before the new hall is built.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from '../../hooks/useDeviceTier'
import { useTheatreAudio } from './audio/useTheatreAudio'
import { Director } from './camera/director'
import { formatConfig, formatKeyOf, type FormatKey } from './config/formats'
import type { TheatreRuntime } from './context'
import { autoQuality, TheatreContext } from './context'
import { buildHall } from './lib/buildLayout'
import TheatreCanvas from './scene/TheatreCanvas'
import { createTheatreStore, TheatreStoreContext, useTheatre, type TheatreStore } from './store/theatreStore'
import type { TheatreProps } from './types'
import BookModal from './ui/BookModal'
import FlashNotice from './ui/FlashNotice'
import FourDXEffectsHud from './ui/FourDXEffectsHud'
import GlassesOverlay from './ui/GlassesOverlay'
import { Hint, Loader, SeatTip } from './ui/Hint'
import IntroModal from './ui/IntroModal'
import SeatControls from './ui/SeatControls'
import SeatInfoPanel from './ui/SeatInfoPanel'
import TierChips from './ui/TierChips'
import WaterOverlay from './ui/WaterOverlay'
import './ui/theatre.css'

const NO_SEATS: readonly string[] = []

function Shell({ props, runtime, store, autoEnter }: { props: TheatreProps; runtime: TheatreRuntime | null; store: TheatreStore; autoEnter: boolean }) {
  const seated = useTheatre((s) => s.mode === 'seated')
  const ready = useTheatre((s) => s.ready)
  const director = runtime?.director
  const { movie, show } = props
  const hallName = store.get().hallName

  // Esc stands you up or closes the booking box; the arrow keys look around from the seat.
  useEffect(() => {
    if (!director) return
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

  // Switched hall from the top bar: straight back to the seat map once the new hall is drawn.
  const entered = useRef(false)
  useEffect(() => {
    if (!autoEnter || !ready || !director || entered.current) return
    entered.current = true
    director.startWalk(true)
  }, [autoEnter, ready, director])

  const cfg = director?.cfg
  return (
    <div className={`t3 ${seated ? 'seated' : ''}`}>
      {runtime && cfg && (
        <TheatreContext.Provider value={runtime}>
          <div className="t3-stage">
            <TheatreCanvas
              key={cfg.key}
              runtime={runtime}
              store={store}
              trailerUrl={movie.trailerUrl}
              trailerInfo={{ title: movie.title, format: cfg.label, certificate: movie.certificate, height: cfg.trailerHeight }}
              effectsTimeline={props.effectsTimeline}
              sideTrailerUrls={movie.sideTrailerUrls}
              sideScreenTimeline={props.sideScreenTimeline}
            />
          </div>
          {cfg.glasses && <GlassesOverlay />}
          {cfg.fx4 && <WaterOverlay />}
          {cfg.fx4 && <FourDXEffectsHud />}
          <TierChips movie={movie} show={show} onExit={props.onExit} onUse2D={props.onUse2D} />
          <Hint />
          <SeatTip />
          <SeatInfoPanel />
          <SeatControls />
          <BookModal movie={movie} show={show} onExit={props.onExit} />
          <IntroModal movie={movie} show={show} onUse2D={props.onUse2D} />
          {cfg.fx4 && <FlashNotice />}
        </TheatreContext.Provider>
      )}
      <Loader name={hallName} ready={ready} />
    </div>
  )
}

/** One format's hall. Remounted (by key) for each format, so nothing carries over. */
function Hall({ props, format, showFormat, autoEnter, switchFormat }: { props: TheatreProps; format: FormatKey; showFormat: FormatKey; autoEnter: boolean; switchFormat: TheatreRuntime['switchFormat'] }) {
  const own = format === showFormat
  const reduced = useReducedMotion()
  // Picked once for the hall, so turning a phone round doesn't rebuild it.
  const [quality] = useState(() => props.quality ?? autoQuality())

  // The hall as it was when you came in. Seats sold while you look round are caught at booking.
  const [cfg] = useState(() => formatConfig(format, own ? props.layoutOverride : undefined))
  const [booked] = useState(() => new Set(own ? props.bookedSeatIds : (props.previewBookedSeatIds?.(format) ?? NO_SEATS)))
  const hall = useMemo(() => buildHall(cfg, booked), [cfg, booked])
  // Previews of other formats show that format's usual prices.
  const pricesKey = own ? JSON.stringify(props.prices) : ''
  const prices = useMemo(() => (pricesKey ? (JSON.parse(pricesKey) as Record<string, number>) : {}), [pricesKey])
  const [store] = useState(() =>
    createTheatreStore({
      hallName: own ? props.show.auditorium : cfg.audi,
      intro: !autoEnter,
      flashesOn: !reduced,
    }),
  )
  const audio = useTheatreAudio(hall)

  const confirm = useRef(props.onSeatConfirm)
  useEffect(() => {
    confirm.current = props.onSeatConfirm
  }, [props.onSeatConfirm])

  // Made in an effect, not during render, so React's double mount in development never leaves
  // a disposed director in use.
  const [director, setDirector] = useState<Director | null>(null)
  useEffect(() => {
    if (!audio) return
    const d = new Director({ hall, prices, store, audio, reducedMotion: reduced, onSeatConfirm: (s) => confirm.current(s) })
    setDirector(d)
    return () => {
      d.dispose()
      setDirector(null)
    }
  }, [hall, prices, store, audio, reduced])

  const runtime = useMemo<TheatreRuntime | null>(() => (director ? { director, quality, showFormat, switchFormat } : null), [director, quality, showFormat, switchFormat])
  return (
    <TheatreStoreContext.Provider value={store}>
      <Shell props={props} runtime={runtime} store={store} autoEnter={autoEnter} />
    </TheatreStoreContext.Provider>
  )
}

export default function TheatreExperience(props: TheatreProps) {
  const showFormat = formatKeyOf(props.show.format)
  const wanted = props.format ?? showFormat
  const [view, setView] = useState({ format: wanted, enter: false, from: wanted })
  // The page changed the format (the address, say): follow it.
  if (view.from !== wanted) setView({ ...view, format: wanted, from: wanted })

  const onChange = useRef(props.onFormatChange)
  useEffect(() => {
    onChange.current = props.onFormatChange
  }, [props.onFormatChange])
  const switchFormat = useCallback((format: FormatKey, enter: boolean) => {
    setView((v) => (v.format === format ? v : { ...v, format, enter }))
    onChange.current?.(format)
  }, [])

  return <Hall key={view.format} props={props} format={view.format} showFormat={showFormat} autoEnter={view.enter} switchFormat={switchFormat} />
}
