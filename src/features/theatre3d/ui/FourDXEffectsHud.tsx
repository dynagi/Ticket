import { useRuntime } from '../context'
import { FX_NAMES } from '../effects/fourdxTimeline'
import { useTheatre } from '../store/theatreStore'

/**
 * 4DX: which effects are running right now. The effects light the names up straight in the
 * DOM every few frames, so the HUD never makes React render while the film plays.
 */
export default function FourDXEffectsHud() {
  const { director } = useRuntime()
  const seated = useTheatre((s) => s.mode === 'seated')
  if (!seated) return null
  return (
    <div
      className="t3-fxh"
      aria-hidden="true"
      ref={(el) => {
        director.fxHud = el
        return () => {
          director.fxHud = null
        }
      }}
    >
      <b>4DX effects now</b>
      {FX_NAMES.filter(([k]) => k !== 'side' || director.cfg.screenx).map(([k, name]) => (
        <span key={k} data-k={k}>
          {name}
        </span>
      ))}
    </div>
  )
}
