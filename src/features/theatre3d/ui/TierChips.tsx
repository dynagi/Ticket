import { useRuntime } from '../context'
import { useTheatre } from '../store/theatreStore'
import type { TheatreMovie, TheatreShow } from '../types'
import { formatOf, showWhen } from './format'

/** The title card and the tier buttons over the seat map. */
export default function TierChips({ movie, show, onExit, onUse2D }: { movie: TheatreMovie; show: TheatreShow; onExit: () => void; onUse2D?: () => void }) {
  const { director } = useRuntime()
  const open = useTheatre((s) => s.mode === 'overview')
  const focus = useTheatre((s) => s.focusTier)
  if (!open) return null
  const { layout, prices } = director
  return (
    <div className="t3-top">
      <div className="glass t3-ttl">
        <button type="button" className="t3-back" onClick={onExit} aria-label="Leave the theatre">
          ←
        </button>
        <div>
          <b>
            {movie.title} · {formatOf(show)}
          </b>
          <span>
            {show.auditorium} · {showWhen(show.startsAt)}
          </span>
        </div>
        {onUse2D && (
          <button type="button" className="b2" onClick={onUse2D}>
            Skip 3D
          </button>
        )}
      </div>
      <div className="glass t3-chips" role="group" aria-label="Seat sections">
        {layout.tierOrder.map((k) => {
          const t = layout.tiers[k]
          return (
            <button key={k} type="button" className="t3-chip" aria-pressed={focus === k} onClick={() => director.focus(k)}>
              <i style={{ background: t.colour }} />
              {t.name}
              <small>₹{prices[k]}</small>
            </button>
          )
        })}
        <button type="button" className="t3-chip" onClick={() => director.best()}>
          <i style={{ background: '#ffc83d' }} />
          Best seat for me
        </button>
        <button type="button" className="t3-chip" onClick={() => director.focus(null)}>
          All seats
        </button>
      </div>
    </div>
  )
}
