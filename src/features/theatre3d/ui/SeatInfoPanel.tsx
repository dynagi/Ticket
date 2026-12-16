import { useMemo, type ChangeEvent } from 'react'
import { useRuntime } from '../context'
import { motionBase, seatsAround, type Seat } from '../lib/buildLayout'
import { balanceText, clearanceLabel, fovLabel, lookUpLabel, offCentreLabel, seatMetrics, verdict } from '../lib/seatMetrics'
import { SCREEN_LOOKS } from '../lib/screenFit'
import { useTheatre } from '../store/theatreStore'
import SeatMatrix from './SeatMatrix'

const BLOCK = ['left', 'middle', 'right']

function Around({ s, me }: { s: Seat | null; me: number }) {
  if (!s)
    return (
      <div className="ai">
        <b>—</b>
        aisle
      </div>
    )
  const mine = s.index === me
  return (
    <div className={mine ? 'me' : s.booked ? 'bk' : ''}>
      <b>{s.id}</b>
      {mine ? 'You' : s.booked ? 'Booked' : 'Free'}
    </div>
  )
}

/** Everything about the seat you are sitting in. */
export default function SeatInfoPanel() {
  const { director } = useRuntime()
  const { hall, cfg } = director
  const seated = useTheatre((s) => s.mode === 'seated')
  const selected = useTheatre((s) => s.selected)
  const glassesOn = useTheatre((s) => s.glassesOn)
  const waterOn = useTheatre((s) => s.waterOn)
  const seat = hall.seats[selected]
  const m = useMemo(() => (seat ? seatMetrics(hall, seat) : null), [hall, seat])

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    director.audio.init()
    director.store.set({ ownTrailer: URL.createObjectURL(f) })
    director.store.toast('Your trailer is playing on the screen')
    e.target.value = ''
  }

  if (!seat || !m) return <aside className="glass t3-panel off" aria-hidden="true" />
  const t = hall.tiers[seat.tier]
  const row = hall.rows[seat.row]
  const max = Math.max(...[...m.main.map((x) => x.metres), m.nearestLeft, m.nearestRight, m.nearestRear, m.nearestOverhead].filter((d): d is number => d !== null))
  const sp = hall.speakers
  const speakerCount = sp.main.length - 1 + sp.walls.length + sp.rear.length + sp.overhead.length
  const base = t.motion ? motionBase(hall, seat) : []
  const bar = (name: string, d: number | null) =>
    d === null ? null : (
    <div className="t3-sp" key={name}>
      <span>{name}</span>
      <div className="tr">
        <i style={{ width: `${((d / max) * 100).toFixed(0)}%` }} />
      </div>
      <b>{d.toFixed(1)} m</b>
    </div>
  )
  const [left, , right] = m.main
  const around = seatsAround(hall, seat)

  return (
    <aside className={`glass t3-panel ${seated ? '' : 'off'}`} aria-label={`About seat ${seat.id}`} aria-hidden={!seated} data-own-keys="">
      <div aria-live="polite">
      <div className="t3-ph">
        <div className="t3-seatno">{seat.id}</div>
        <div>
          <b style={{ fontSize: 18 }}>
            {t.name} · ₹{director.seatPrice(seat)}
          </b>
          <div className="sub">
            {cfg.label} · Row {row.letter} · Seat {seat.number} · {BLOCK[seat.block]} block{seat.edge ? ' · aisle seat' : ''}
          </div>
        </div>
        <div className="t3-sc">
          <b>{m.score}</b>
          <small>seat score</small>
        </div>
      </div>
      <p className="t3-verdict">{verdict(m.score)}</p>
      </div>
      <div className="t3-bal">
        Screen: <b>{SCREEN_LOOKS[cfg.key].name}</b>. The trailer is fitted and graded for it.
      </div>
      {cfg.glasses && (
        <div className="t3-bal">
          3D glasses: <b>{glassesOn ? 'on' : 'off'}</b>.{' '}
          {glassesOn
            ? 'Each eye gets its own image, so things float in front of the screen. The picture is a bit dimmer through the lenses.'
            : 'Without glasses you see both eye images at once, so the picture looks doubled and blurry.'}
        </div>
      )}
      {base.length > 0 && (
        <div className="t3-bal">
          Your motion base:{' '}
          <b>
            {base[0].id}–{base[base.length - 1].id}
          </b>{' '}
          move together. Water at your seat: <b>{waterOn ? 'on' : 'off'}</b>.
        </div>
      )}
      {m.sideScreens && (
        <div className="t3-bal">
          Side screens: the left wall picture is <b>{m.sideScreens.left.toFixed(1)} m</b> away, the right one <b>{m.sideScreens.right.toFixed(1)} m</b>.{' '}
          {m.sideScreens.beside ? 'From here you see both side walls by turning your head a little.' : 'You sit behind the side screens, so they fill the edges of your view.'}
        </div>
      )}
      {m.nearestOverhead !== null && (
        <div className="t3-bal">
          Nearest overhead speaker: <b>{m.nearestOverhead.toFixed(1)} m</b> from your ears{cfg.atmos ? `, one of ${speakerCount} speakers in this room` : ''}.
        </div>
      )}
      <div className="t3-g2">
        <div className="t3-st">
          <small>Distance to screen</small>
          <b>{m.distance.toFixed(1)} m</b>
          <em>
            Row {seat.row + 1} of {hall.rows.length}
          </em>
        </div>
        <div className="t3-st">
          <small>Screen fills</small>
          <b>{m.fov.toFixed(0)}°</b>
          <em>{fovLabel(m.fov, cfg)}</em>
        </div>
        <div className="t3-st">
          <small>Looking up</small>
          <b>{m.lookUp.toFixed(0)}°</b>
          <em>{lookUpLabel(m.lookUp)}</em>
        </div>
        <div className="t3-st">
          <small>Off centre</small>
          <b>{m.offCentre.toFixed(0)}°</b>
          <em>{offCentreLabel(m.offCentre)}</em>
        </div>
        <div className="t3-st">
          <small>Floor height</small>
          <b>{seat.y.toFixed(2)} m</b>
          <em>{seat.y > 0.5 ? 'Stadium step, raised' : 'Flat front section'}</em>
        </div>
        <div className="t3-st">
          <small>Legroom</small>
          <b>{m.legroom} cm</b>
          <em>Seat width {Math.round(seat.width * 100)} cm</em>
        </div>
      </div>
      <h3>View over the row in front</h3>
      <div className="t3-bal">
        {clearanceLabel(m.clearance)}
        {m.clearance !== null && ` (${m.clearance > 0 ? '+' : ''}${m.clearance.toFixed(0)} cm over a seated head)`}.
      </div>
      <h3>Speakers, measured from your ears</h3>
      {m.main.map((x) => bar(x.name, x.metres))}
      {bar('Nearest left wall', m.nearestLeft)}
      {bar('Nearest right wall', m.nearestRight)}
      {bar('Nearest rear', m.nearestRear)}
      {bar('Nearest overhead', m.nearestOverhead)}
      <div className="t3-bal">
        {balanceText(left.metres, right.metres)} Sound score {m.sound}/100.
      </div>
      <h3>This auditorium</h3>
      <dl className="t3-fa">
        {cfg.facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h3>Seats around you</h3>
      <div className="t3-nb">
        {around.map((s, k) => (
          <Around key={k} s={s} me={seat.index} />
        ))}
      </div>
      <div className="t3-fine" style={{ marginTop: 6 }}>
        Top row is behind you, bottom row is in front.
      </div>
      <h3>Seat map</h3>
      <SeatMatrix selected={selected} />
      <div className="t3-lg">
        {cfg.tiers.map((x) => (
          <span key={x.key}>
            <i style={{ background: x.colour }} />
            {x.name}
          </span>
        ))}
        <span>
          <i style={{ background: '#4a4758' }} />
          Booked
        </span>
        <span>
          <i style={{ background: '#ffc83d' }} />
          You
        </span>
      </div>
      <details>
        <summary>Play your own trailer on the screen</summary>
        <div>Pick an MP4 or WebM file from your device. It plays on the screen with its own sound.</div>
        <input type="file" accept="video/mp4,video/webm" onChange={onFile} aria-label="Trailer file" />
      </details>
      <p className="t3-fine">Measurements come from this 3D theatre’s layout.</p>
    </aside>
  )
}
