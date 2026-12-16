import { useEffect, useRef } from 'react'
import { useRuntime } from '../context'
import { useTheatre } from '../store/theatreStore'
import { FormatPicker } from './FormatPicker'
import type { TheatreMovie, TheatreShow } from '../types'
import { movieTags, showWhen } from './format'

/** Drawn poster for a film with no poster image. */
function DrawnPoster() {
  return (
    <svg viewBox="0 0 230 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="230" height="320" fill="#2b1667" />
      <rect y="150" width="230" height="170" fill="#6c3bff" />
      <circle cx="160" cy="105" r="34" fill="#ffc83d" />
      <path d="M0 320V214h26v-40h22v60h18v-92h30v70h20v-36h28v58h16v-78h34v54h16v-20h20v130z" fill="#151a3d" />
      <g stroke="#f4f0ff" strokeOpacity=".5" strokeWidth="1.4">
        <path d="M20 10l-8 26M60 30l-8 26M110 0l-8 26M150 40l-8 26M200 14l-8 26M40 90l-8 26M90 120l-8 26M190 150l-8 26M130 170l-8 26M30 160l-8 26M210 90l-8 26M70 200l-8 26" />
      </g>
      <g fill="#ffc83d">
        <rect x="74" y="160" width="4" height="6" />
        <rect x="84" y="176" width="4" height="6" />
        <rect x="152" y="200" width="4" height="6" />
        <rect x="186" y="214" width="4" height="6" />
        <rect x="104" y="226" width="4" height="6" />
      </g>
    </svg>
  )
}

export default function IntroModal({ movie, show, onUse2D }: { movie: TheatreMovie; show: TheatreShow; onUse2D?: () => void }) {
  const { director } = useRuntime()
  const open = useTheatre((s) => s.intro && s.ready)
  const flashesOn = useTheatre((s) => s.flashesOn)
  const cfg = director.cfg
  const yes = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (open) yes.current?.focus()
  }, [open])
  if (!open) return null
  const where = [show.venue, show.auditorium, showWhen(show.startsAt)].filter(Boolean).join(' · ')
  const enter = (skip: boolean) => {
    if (cfg.fx4) director.store.set({ flashNoticeSeen: true })
    director.startWalk(skip)
  }
  return (
    <div className="t3-intro">
      <div className="glass" role="dialog" aria-modal="true" aria-labelledby="t3-intro-title">
        <div className={`t3-poster ${movie.posterUrl ? 'has-img' : ''}`}>
          {movie.posterUrl ? <img src={movie.posterUrl} alt="" /> : <DrawnPoster />}
          <div>
            <b>{movie.title}</b>
            <span style={{ fontSize: 13, opacity: 0.85 }}>In cinemas · {cfg.label}</span>
          </div>
        </div>
        <div className="t3-ib">
          <div className="t3-where">{where}</div>
          <h1 id="t3-intro-title">{movie.title}</h1>
          <div className="t3-meta">
            {movieTags(movie, { ...show, format: cfg.label }).map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
          <div className="t3-fl" id="t3-fmt-label">
            Choose your screen
          </div>
          <FormatPicker />
          <div className="t3-tag">{cfg.tag}</div>
          {cfg.fx4 && (
            <div className="t3-flash" role="note">
              This hall uses strobe lights and lightning flashes.{' '}
              {director.reduced ? (
                'They stay off here, because your device asks for reduced motion.'
              ) : (
                <button type="button" className="t3-link" aria-pressed={!flashesOn} onClick={() => director.toggleFlashes()}>
                  {flashesOn ? 'Turn flashes off' : 'Flashes are off. Turn them back on'}
                </button>
              )}
            </div>
          )}
          <div className="t3-ask">Do you want to walk inside the theatre and choose your seat yourself?</div>
          <div className="t3-acts">
            <button ref={yes} type="button" className="b1" onClick={() => enter(false)}>
              Yes, take me inside
            </button>
            <button type="button" className="b2" onClick={() => enter(true)}>
              Skip the walk, show seats
            </button>
          </div>
          <p className="t3-note">
            The theatre has real speaker sound, so turn your volume up. Headphones feel the most real.
            {onUse2D && (
              <>
                {' '}
                <button type="button" className="t3-link" onClick={onUse2D}>
                  Use the simple seat map instead
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  )
}
