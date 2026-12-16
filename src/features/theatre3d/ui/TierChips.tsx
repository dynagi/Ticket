import { tierPrice } from '../config/formats'
import { useRuntime } from '../context'
import { useTheatre } from '../store/theatreStore'
import type { TheatreMovie, TheatreShow } from '../types'
import { showWhen } from './format'
import { FormatSelect } from './FormatPicker'

/** The title card and the tier buttons over the seat map. */
export default function TierChips({ movie, show, onExit, onUse2D }: { movie: TheatreMovie; show: TheatreShow; onExit: () => void; onUse2D?: () => void }) {
  const { director, showFormat } = useRuntime()
  const open = useTheatre((s) => s.mode === 'overview')
  const focus = useTheatre((s) => s.focusTier)
  if (!open) return null
  const { cfg } = director
  const own = cfg.key === showFormat
  return (
    <div className="t3-top">
      <div className="glass t3-ttl">
        <button type="button" className="t3-back" onClick={onExit} aria-label="Leave the theatre">
          ←
        </button>
        <div>
          <b>
            {movie.title} · {cfg.label}
          </b>
          <span>
            {own ? `${show.auditorium} · ${showWhen(show.startsAt)}` : `${cfg.audi} · a preview of this format`}
          </span>
        </div>
        <FormatSelect />
        {onUse2D && (
          <button type="button" className="b2" onClick={onUse2D}>
            Skip 3D
          </button>
        )}
      </div>
      <div className="glass t3-chips" role="group" aria-label="Seat sections">
        {cfg.tiers.map((t) => (
          <button key={t.key} type="button" className="t3-chip" aria-pressed={focus === t.key} onClick={() => director.focus(t.key)}>
            <i style={{ background: t.colour }} />
            {t.name}
            <small>₹{tierPrice(cfg, director.prices, t.key)}</small>
          </button>
        ))}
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
