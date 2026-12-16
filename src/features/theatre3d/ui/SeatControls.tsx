import { useRuntime } from '../context'
import { useTheatre } from '../store/theatreStore'

/** The buttons along the bottom while you sit in a seat. */
export default function SeatControls() {
  const { director } = useRuntime()
  const seated = useTheatre((s) => s.mode === 'seated')
  const spinning = useTheatre((s) => s.spinning)
  const speakers = useTheatre((s) => s.speakerView)
  const lightsUp = useTheatre((s) => s.lightsUp)
  const muted = useTheatre((s) => s.muted)
  const selected = useTheatre((s) => s.selected)
  const glassesOn = useTheatre((s) => s.glassesOn)
  const waterOn = useTheatre((s) => s.waterOn)
  const flashesOn = useTheatre((s) => s.flashesOn)
  const soundObject = useTheatre((s) => s.showSoundObject)
  if (!seated) return null
  const { cfg } = director
  const seat = director.hall.seats[selected]
  return (
    <div className="t3-sbar" role="toolbar" aria-label="Seat controls">
      <button type="button" className="b2" onClick={() => director.backToMap()}>
        Change seat
      </button>
      {!director.reduced && (
        <button type="button" className="b2" aria-pressed={spinning} onClick={() => director.toggleSpin()}>
          Look around 360°
        </button>
      )}
      <button type="button" className="b2" onClick={() => director.faceScreen()}>
        Face screen
      </button>
      <button type="button" className="b2" aria-pressed={speakers} onClick={() => director.toggleSpeakers()}>
        Speakers
      </button>
      <button type="button" className="b2" aria-pressed={lightsUp} onClick={() => director.toggleLights()}>
        {lightsUp ? 'Lights down' : 'Lights up'}
      </button>
      <button type="button" className="b2" aria-pressed={muted} onClick={() => director.toggleSound()}>
        {muted ? 'Sound off' : 'Sound on'}
      </button>
      {cfg.glasses && (
        <button type="button" className="b2" aria-pressed={glassesOn} onClick={() => director.toggleGlasses()}>
          {glassesOn ? '3D glasses on' : '3D glasses off'}
        </button>
      )}
      {cfg.fx4 && (
        <button type="button" className="b2" aria-pressed={waterOn} onClick={() => director.toggleWater()}>
          {waterOn ? 'Water on' : 'Water off'}
        </button>
      )}
      {cfg.fx4 && !director.reduced && (
        <button type="button" className="b2" aria-pressed={flashesOn} onClick={() => director.toggleFlashes()}>
          {flashesOn ? 'Flashes on' : 'Flashes off'}
        </button>
      )}
      {cfg.atmos && (
        <button type="button" className="b2" aria-pressed={soundObject} onClick={() => director.toggleSoundObject()}>
          Show sound moving
        </button>
      )}
      {seat && (
        <button type="button" className="b1" data-book="" onClick={() => director.openBook()}>
          Book {seat.id} · ₹{director.seatPrice(seat)}
        </button>
      )}
    </div>
  )
}
