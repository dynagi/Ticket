// Everything laid over the station: where you are in the journey, what the place in front of you
// wants, and the ticket that follows you through it. The choosing can be done in the scene — the
// pins on the route map, the snacks on the stall, the code on the payment stand, the berths in the
// coach — and every one of those choices can also be made from these panels.

import { useEffect, useMemo, useState } from 'react'
import { navigateTo } from '../app/navigator'
import { BERTH_NAMES, bestBerth, berthLabel, coachesIn, coachPlan, freeBerths, type BerthKind } from './data/coach'
import { CLASSES, reachableDestinations, clock, daysLater, fareFor, nextDays, span, trainsOn } from './data/trains'
import { bill, blocking, reachable, SNACKS, STEPS, STEP_NAMES, type Step } from './journey'
import { plan, rail, takeBerth, takeTrain, toggleSnack, useRail } from './store'
import { coachFor, spotFor } from './world/station'
import { walkTo } from './world/Walker'

const money = (n: number) => `₹${n.toLocaleString('en-IN')}`

const ordinal = (n: number) => {
  const teen = n % 100 >= 11 && n % 100 <= 13
  return `${n}${teen ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}

/** What a first visitor is asked to do at each place, in one line. */
const WHAT_TO_DO: Record<Step, string> = {
  forecourt: 'Pick the day you travel, then walk in.',
  booking: 'Choose where you are going, a train and a class.',
  chai: 'Something for the journey, or walk on.',
  payment: 'Scan the code or tap a card.',
  board: 'Find your train and its platform.',
  platform: 'Walk to your coach and climb in.',
  coach: 'Pick a berth, sit in it, book it.',
}

/** Go to a step: walk there in the station, or climb aboard. */
function go(step: Step) {
  const s = rail.get()
  if (step === 'coach') {
    const coach = coachFor(s)
    if (coach) rail.set({ coach, step: 'coach', coachView: 'above' })
    return
  }
  if (s.step === 'coach') {
    // Off the train and back onto the platform beside its door, then on from there.
    const door = spotFor('platform', s)
    rail.set({ step: 'platform', coachView: 'above', overBerth: null, ...(door ? { x: door.x, z: door.z, angle: door.angle } : {}) })
    if (step !== 'platform') window.setTimeout(() => walkTo(step), 300)
    return
  }
  walkTo(step)
}

/** The row of places along the top. */
function Steps() {
  const step = useRail((s) => s.step)
  const walking = useRail((s) => s.walkingTo)
  const choices = useRail((s) => s)
  return (
    <nav aria-label="The journey" className="pointer-events-auto flex min-w-0 flex-nowrap items-center gap-1 overflow-x-auto md:flex-wrap md:gap-1.5">
      {STEPS.map((s, i) => {
        const open = reachable(s, choices)
        const now = s === step
        return (
          <button
            key={s}
            type="button"
            disabled={!open || now || walking !== null || choices.booked}
            onClick={() => go(s)}
            aria-current={now ? 'step' : undefined}
            aria-label={`${i + 1}. ${STEP_NAMES[s]}`}
            title={STEP_NAMES[s]}
            className={`shrink-0 rounded-full px-2.5 py-1.5 text-xs font-semibold tracking-wide transition md:px-3 ${
              now ? 'bg-ivory text-umber' : open ? 'bg-white/10 text-ivory/85 hover:bg-white/20' : 'bg-white/5 text-ivory/35'
            }`}
          >
            <span className={`opacity-60 ${now ? 'mr-1.5' : 'md:mr-1.5'}`}>{i + 1}</span>
            <span className={now ? '' : 'hidden md:inline'}>{STEP_NAMES[s]}</span>
          </button>
        )
      })}
    </nav>
  )
}

/** The ticket: the running account of the trip, kept in the corner. */
function Ticket() {
  const c = useRail((s) => s)
  const sum = useMemo(() => bill(c), [c])
  const [open, setOpen] = useState(false)
  if (!c.train) return null
  const t = c.train
  const coach = coachFor(c)
  const berth = c.berth && c.coach ? coachPlan(t, c.coach)?.berths.find((b) => b.n === c.berth) : null
  return (
    <aside className="pointer-events-auto w-full rounded-2xl bg-umber/85 p-3 text-ivory ring-1 ring-white/15 backdrop-blur md:w-72 md:p-4">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left md:hidden">
        <span className="font-display text-lg">
          CSMT <span className="text-ivory/40">→</span> {t.dest.code}
          {berth && <span className="ml-2 text-sm text-aqua">{c.coach}/{berth.n}</span>}
        </span>
        <span className="flex items-center gap-2 text-sm tabular-nums">
          {money(sum.total)}
          <span aria-hidden="true" className={`text-ivory/60 transition ${open ? 'rotate-180' : ''}`}>▾</span>
        </span>
      </button>
      <div className={open ? 'mt-2 md:mt-0' : 'hidden md:block'}>
        <p className="text-[11px] uppercase tracking-[0.18em] text-ivory/55">Journey ticket</p>
        <p className="mt-1 font-display text-2xl">
          CSMT <span className="text-ivory/40">→</span> {t.dest.code}
        </p>
        <p className="text-sm text-ivory/70">
          {t.number} {t.name}
        </p>
        <p className="text-xs text-ivory/50">
          {nextDays().find((d) => d.key === c.day)?.date ?? c.day} · {clock(t.departs)} → {clock(t.departs + t.minutes)}
          {daysLater(t) ? ` +${daysLater(t)}` : ''} · {span(t.minutes)}
        </p>
        <p className="text-xs text-ivory/50">
          Platform {t.platform}
          {c.klass && ` · ${CLASSES[c.klass].name}`}
          {coach && ` · Coach ${coach}`}
        </p>
        {berth && (
          <p className="mt-2 text-sm">
            Berth <strong className="font-semibold text-aqua">{berth.n} {BERTH_NAMES[berth.kind]}</strong>
          </p>
        )}
        <dl className="mt-3 space-y-1 border-t border-white/15 pt-3 text-sm">
          {sum.lines.map((l, i) => (
            <div key={`${l.label}${i}`} className="flex justify-between gap-3">
              <dt className="truncate text-ivory/70">{l.label}</dt>
              <dd className="shrink-0 tabular-nums">{money(l.rupees)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-3 border-t border-white/15 pt-2 font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums">{money(sum.total)}</dd>
          </div>
        </dl>
        {c.paid && <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-aqua">Paid</p>}
      </div>
    </aside>
  )
}

/** Shown once: you are in a station you can walk, and everything can be done from the panel. */
function Welcome() {
  const [shown, setShown] = useState(() => {
    try {
      return window.localStorage.getItem('aura.rail.welcomed') !== 'yes'
    } catch {
      return true
    }
  })
  const close = () => {
    setShown(false)
    try {
      window.localStorage.setItem('aura.rail.welcomed', 'yes')
    } catch {
      // Not remembered; shown again next time.
    }
  }
  if (!shown) return null
  return (
    <div className="pointer-events-auto fixed inset-0 z-30 grid place-items-center bg-umber/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl bg-umber p-5 text-ivory ring-1 ring-white/20">
        <h2 className="font-display text-2xl">Mumbai CSMT</h2>
        <p className="mt-2 text-sm text-ivory/80">
          You are at the gates of the terminus. Walk in through the Star Chamber, where tickets are
          sold, past the chai stall, to the departure board and out along the platform to your coach.
        </p>
        <p className="mt-2 text-sm text-ivory/80">
          Walk with <b>W A S D</b> or the arrows, turn with <b>Q</b> / <b>E</b> or a drag, run with
          <b> Shift</b>. You never have to: every choice is also in the panel, and the places along
          the top take you straight there.
        </p>
        <button
          type="button"
          onClick={close}
          className="mt-4 w-full rounded-full bg-ivory px-4 py-2 text-sm font-semibold text-umber transition hover:bg-gold-bright"
        >
          Into the station
        </button>
      </div>
    </div>
  )
}

/** The day of travel, as the clock over the door would have you choose it. */
function Days() {
  const day = useRail((s) => s.day)
  const days = useMemo(() => nextDays(), [])
  return (
    <div className="mt-3 grid grid-cols-4 gap-1.5">
      {days.map((d) => (
        <button
          key={d.key}
          type="button"
          onClick={() => plan({ day: d.key })}
          aria-pressed={d.key === day}
          className={`rounded-lg px-1.5 py-1.5 text-center text-xs transition ${d.key === day ? 'bg-aqua/20 ring-1 ring-aqua/60' : 'bg-white/5 hover:bg-white/15'}`}
        >
          <span className="block font-semibold">{d.label}</span>
          <span className="block text-[11px] text-ivory/60">{d.date}</span>
        </button>
      ))}
    </div>
  )
}

/** The reservation window, in words: where to, which train, which class. */
function Reservation() {
  const day = useRail((s) => s.day)
  const to = useRail((s) => s.to)
  const chosen = useRail((s) => s.train)
  const klass = useRail((s) => s.klass)
  const places = useMemo(() => reachableDestinations(), [])
  const trains = useMemo(() => trainsOn(day, to), [day, to])
  const field = 'mt-1 w-full rounded-lg bg-black/35 px-2 py-1.5 text-sm text-ivory ring-1 ring-white/15 focus:outline-none focus:ring-aqua/70'
  return (
    <div className="mt-3">
      <label className="block text-[11px] uppercase tracking-wider text-ivory/55">
        From Mumbai CSMT to
        <select value={to ?? ''} onChange={(e) => plan({ to: e.target.value || null })} className={field}>
          <option value="">Anywhere: show every train</option>
          {places.map((p) => (
            <option key={p.code} value={p.code}>
              {p.city} ({p.code})
            </option>
          ))}
        </select>
      </label>
      <p className="mt-3 text-[11px] uppercase tracking-wider text-ivory/55">{trains.length} trains</p>
      <ul className="mt-1 max-h-[38dvh] space-y-1.5 overflow-y-auto pr-1 md:max-h-72">
        {trains.map((t) => {
          const mine = chosen?.number === t.number
          return (
            <li key={t.number} className={`rounded-lg p-2 text-sm transition ${mine ? 'bg-aqua/15 ring-1 ring-aqua/50' : 'bg-white/5'}`}>
              <button type="button" onClick={() => takeTrain(t, mine ? klass : null)} className="flex w-full items-baseline justify-between gap-2 text-left">
                <span className="tabular-nums font-semibold">{clock(t.departs)}</span>
                <span className="min-w-0 flex-1 truncate">
                  {t.number} {t.name}
                </span>
                <span className="shrink-0 text-xs text-ivory/60">{t.dest.code} · {span(t.minutes)}</span>
              </button>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {t.classes.map((k) => {
                  const left = t.left[k] ?? 0
                  const on = mine && klass === k
                  return (
                    <button
                      key={k}
                      type="button"
                      disabled={!left}
                      onClick={() => takeTrain(t, k)}
                      title={CLASSES[k].blurb}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold tabular-nums transition disabled:opacity-35 ${
                        on ? 'bg-aqua text-umber' : 'bg-white/10 hover:bg-white/20'
                      }`}
                    >
                      {k} · {money(fareFor(t, k, t.km))}
                      <span className={on ? 'ml-1 text-umber/70' : 'ml-1 text-ivory/50'}>{left ? `${left} left` : 'full'}</span>
                    </button>
                  )
                })}
              </div>
            </li>
          )
        })}
      </ul>
      {klass && <p className="mt-2 text-xs text-ivory/60">{CLASSES[klass].blurb}</p>}
      <p className="mt-2 text-[11px] leading-snug text-ivory/45">
        Real trains that start from CSMT, at their timetabled times. Fares, platforms, coaches and
        berths are worked out here for the demo; nothing is really booked.
      </p>
    </div>
  )
}

function Snacks() {
  const chosen = useRail((s) => s.snacks)
  return (
    <ul className="mt-3 grid grid-cols-2 gap-1.5">
      {SNACKS.map((s) => {
        const on = chosen.includes(s.id)
        return (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => toggleSnack(s.id)}
              aria-pressed={on}
              title={s.note}
              className={`w-full rounded-lg px-2 py-1.5 text-left text-xs transition ${on ? 'bg-aqua/20 ring-1 ring-aqua/60' : 'bg-white/5 hover:bg-white/15'}`}
            >
              <span className="block font-semibold">{s.name}</span>
              <span className="block text-ivory/60">{money(s.rupees)}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

const PREFS: BerthKind[] = ['LB', 'MB', 'UB', 'SL', 'SU']
const SEAT_PREFS: BerthKind[] = ['WS', 'AS', 'MS']

/** Choosing a berth aboard: the coach, what is free in it, and booking the one you are in. */
function BerthPanel() {
  const train = useRail((s) => s.train)
  const klass = useRail((s) => s.klass)
  const coachId = useRail((s) => s.coach)
  const berthN = useRail((s) => s.berth)
  const view = useRail((s) => s.coachView)
  const booked = useRail((s) => s.booked)
  const coaches = useMemo(() => (train && klass ? coachesIn(train, klass) : []), [train, klass])
  const p = useMemo(() => (train && coachId ? coachPlan(train, coachId) : null), [train, coachId])
  if (!train || !klass || !p) return <p className="mt-1 text-sm text-ivory/75">No coach yet.</p>
  const free = freeBerths(p)
  const mine = berthN && rail.get().coach === p.coach.id ? p.berths.find((b) => b.n === berthN) ?? null : null
  const i = coaches.findIndex((c) => c.id === p.coach.id)
  const move = (d: number) => {
    const next = coaches[(i + d + coaches.length) % coaches.length]
    if (next) rail.set({ coach: next.id, berth: null, coachView: 'above', overBerth: null })
  }
  const seats = p.layout === 'chair4' || p.layout === 'chair5'
  const prefs = (seats ? SEAT_PREFS : PREFS).filter((k) => p.berths.some((b) => b.kind === k))
  const want = (kind: BerthKind) => {
    const b = bestBerth(p, kind)
    if (b) takeBerth(p.coach.id, b.n)
  }
  return (
    <div className="mt-1">
      <p className="text-sm text-ivory/75">
        {view === 'berth' ? 'This is your berth, and the view from it. Book it, or look at another.' : 'The roof is off. Tap a coloured berth; grey ones are taken.'}
      </p>
      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-white/5 px-2 py-1.5">
        <button type="button" disabled={coaches.length < 2 || booked} onClick={() => move(-1)} aria-label="Previous coach" className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold disabled:opacity-30">
          ◀
        </button>
        <p className="text-center text-sm">
          Coach <strong className="font-semibold">{p.coach.id}</strong>
          <span className="block text-[11px] text-ivory/55">{CLASSES[klass].name} · {free.length} free</span>
        </p>
        <button type="button" disabled={coaches.length < 2 || booked} onClick={() => move(1)} aria-label="Next coach" className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold disabled:opacity-30">
          ▶
        </button>
      </div>
      {!booked && (
        <div className="mt-2 flex flex-wrap gap-1">
          {prefs.map((k) => {
            const any = free.some((b) => b.kind === k)
            return (
              <button key={k} type="button" disabled={!any} onClick={() => want(k)} className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/20 disabled:opacity-30">
                {BERTH_NAMES[k]}
              </button>
            )
          })}
        </div>
      )}
      {!booked && (
        <div className="mt-2 flex max-h-28 flex-wrap gap-1 overflow-y-auto rounded-xl bg-white/5 p-2">
          {free.map((b) => (
            <button
              key={b.n}
              type="button"
              onClick={() => takeBerth(p.coach.id, b.n)}
              onPointerEnter={() => rail.set({ overBerth: b.n })}
              onPointerLeave={() => rail.get().overBerth === b.n && rail.set({ overBerth: null })}
              title={BERTH_NAMES[b.kind]}
              className={`rounded-md px-1.5 py-1 text-[11px] font-semibold tabular-nums transition ${
                b.n === mine?.n ? 'bg-aqua text-umber' : b.kind === 'LB' || b.kind === 'WS' ? 'bg-white/15 hover:bg-white/25' : 'bg-white/5 text-ivory/70 hover:bg-white/15'
              }`}
            >
              {b.n}
              <span className="ml-0.5 opacity-60">{b.kind}</span>
            </button>
          ))}
        </div>
      )}
      {mine ? (
        <div className="mt-3 rounded-xl bg-white/10 p-3">
          <p className="font-display text-lg">{berthLabel(p, mine)}</p>
          <p className="text-xs text-ivory/65">{mine.window ? 'By the window' : mine.seat ? 'Away from the window' : mine.kind === 'UB' || mine.kind === 'SU' ? 'Up top: quiet, and nobody sits on it by day' : 'By the aisle'}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={booked}
              onClick={() => rail.set({ coachView: view === 'berth' ? 'above' : 'berth' })}
              className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20 disabled:opacity-40"
            >
              {view === 'berth' ? 'See the whole coach' : 'Sit in it'}
            </button>
            <button
              type="button"
              disabled={booked}
              onClick={() => rail.set({ booked: true, coachView: 'berth' })}
              className="rounded-full bg-ivory px-3 py-1.5 text-xs font-semibold text-umber disabled:opacity-40"
            >
              {booked ? 'Booked' : 'Book this berth'}
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-xs text-ivory/55">Nothing chosen yet.</p>
      )}
      {booked && <Booked />}
    </div>
  )
}

/** The end of the journey: what was booked, the train pulling out, and the way back to the city. */
function Booked() {
  const train = useRail((s) => s.train)
  const coach = useRail((s) => s.coach)
  const berth = useRail((s) => s.berth)
  const total = useMemo(() => bill(rail.get()).total, [])
  const [left, setLeft] = useState(12)
  const [holding, setHolding] = useState(false)
  useEffect(() => {
    if (holding) return
    if (left <= 0) {
      rail.reset()
      navigateTo('/')
      return
    }
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => window.clearTimeout(t)
  }, [left, holding])
  return (
    <div className="mt-3 rounded-xl bg-aqua/15 p-3 ring-1 ring-aqua/40">
      <p className="font-display text-lg text-aqua">Booked · departing</p>
      <p className="mt-0.5 text-sm text-ivory/80">
        {train?.number} {train?.name} · CSMT to {train?.dest.city} · {coach}/{berth} · {money(total)}
      </p>
      <p className="mt-1 text-xs text-ivory/55">{holding ? 'Staying aboard. Leave when you are ready.' : `Back to the city in ${left}s.`}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            rail.reset()
            navigateTo('/')
          }}
          className="rounded-full bg-ivory px-3 py-1.5 text-xs font-semibold text-umber"
        >
          Back to the city now
        </button>
        {!holding && (
          <button type="button" onClick={() => setHolding(true)} className="rounded-full border border-ivory/25 px-3 py-1.5 text-xs font-semibold text-ivory/80 hover:border-ivory/50">
            Stay aboard
          </button>
        )}
      </div>
    </div>
  )
}

/** What the place in front of you wants, and the way on from it. */
function Counter() {
  const c = useRail((s) => s)
  const step = c.step
  const stop = blocking(step, c)
  const next = STEPS[STEPS.indexOf(step) + 1] ?? null
  const [folded, setFolded] = useState<string | null>(null)
  const shut = folded === step
  const coach = coachFor(c)
  const coachAt = c.train && coach ? c.train.rake.findIndex((k) => k.id === coach) : -1
  const nextLabel: Partial<Record<Step, string>> = {
    booking: 'Walk into the Star Chamber',
    chai: 'On to the chai stall',
    payment: 'On to the payment window',
    board: 'Out to the departure board',
    platform: c.train ? `To platform ${c.train.platform}` : 'To the platform',
    coach: coach ? `Board coach ${coach}` : 'Board',
  }
  return (
    <section className="pointer-events-auto w-full rounded-2xl bg-umber/85 p-3 text-ivory ring-1 ring-white/15 backdrop-blur md:w-80 md:p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg md:text-xl">{STEP_NAMES[step]}</h2>
          <p className="text-[11px] uppercase tracking-wider text-aqua/80">{WHAT_TO_DO[step]}</p>
        </div>
        <button
          type="button"
          onClick={() => setFolded(shut ? null : step)}
          aria-expanded={!shut}
          aria-label={shut ? 'Show the panel' : 'Fold the panel away'}
          className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-ivory/80 md:hidden"
        >
          {shut ? 'Show' : 'Hide'}
        </button>
      </div>
      <div className={shut ? 'hidden md:block' : ''}>
        {step === 'forecourt' && (
          <>
            <p className="mt-1 text-sm text-ivory/75">
              Chhatrapati Shivaji Maharaj Terminus: Victoria Terminus, as it opened in 1888. The
              clock in the gable keeps the real time.
            </p>
            <Days />
          </>
        )}
        {step === 'booking' && (
          <>
            <p className="mt-1 text-sm text-ivory/75">The pins on the map over the windows choose where you are going, too.</p>
            <Reservation />
          </>
        )}
        {step === 'chai' && (
          <>
            <p className="mt-1 text-sm text-ivory/75">{c.snacks.length ? `${c.snacks.length} for the journey. Take more, or walk on.` : 'Take something off the counter, or walk on. Nothing is required.'}</p>
            <Snacks />
          </>
        )}
        {step === 'payment' && (
          <>
            <p className="mt-1 text-sm text-ivory/75">
              {c.paid ? 'Paid. Your ticket is printing.' : `${money(bill(c).total)} to pay. Scan the code on the stand, or tap a card on the machine.`}
            </p>
            {!c.paid && (
              <button
                type="button"
                disabled={c.tapping}
                onClick={() => {
                  rail.set({ tapping: true })
                  window.setTimeout(() => rail.set({ tapping: false, paid: true }), 1400)
                }}
                className="mt-2 w-full rounded-full bg-aqua/20 px-4 py-2 text-sm font-semibold text-aqua transition hover:bg-aqua/30 disabled:opacity-50"
              >
                {c.tapping ? 'Waiting for the bank…' : 'Pay with UPI'}
              </button>
            )}
          </>
        )}
        {step === 'board' && c.train && (
          <p className="mt-1 text-sm text-ivory/75">
            <strong className="text-aqua">{c.train.number} {c.train.name}</strong> leaves from platform {c.train.platform} at {clock(c.train.departs)}. It is lit on the board.
          </p>
        )}
        {step === 'platform' && c.train && coach && (
          <p className="mt-1 text-sm text-ivory/75">
            Coach <strong className="text-aqua">{coach}</strong> is the {ordinal(coachAt + 1)} from the engine.
            Its number is lit on the board over the platform, and its door is outlined.
          </p>
        )}
        {step === 'coach' && <BerthPanel />}
        {stop && step !== 'coach' && <p className="mt-3 text-xs text-marigold">{stop}</p>}
        {next && step !== 'coach' && (
          <button
            type="button"
            disabled={!!stop || c.walkingTo !== null}
            onClick={() => go(next)}
            className="mt-3 w-full rounded-full bg-ivory px-4 py-2 text-sm font-semibold text-umber transition disabled:opacity-40"
          >
            {nextLabel[next] ?? `On to the ${STEP_NAMES[next].toLowerCase()}`}
          </button>
        )}
      </div>
    </section>
  )
}

/** The thumb pad, for walking on a touchscreen. */
function Pad() {
  const step = useRail((s) => s.step)
  if (step === 'coach') return null
  const set = (x: number, y: number) => rail.set({ pad: { x, y } })
  const hold = (x: number, y: number) => ({
    onPointerDown: () => set(x, y),
    onPointerUp: () => set(0, 0),
    onPointerLeave: () => set(0, 0),
    onPointerCancel: () => set(0, 0),
  })
  const turn = (t: number) => ({
    onPointerDown: () => rail.set({ turn: t }),
    onPointerUp: () => rail.set({ turn: 0 }),
    onPointerLeave: () => rail.set({ turn: 0 }),
    onPointerCancel: () => rail.set({ turn: 0 }),
  })
  return (
    <div className="pointer-events-auto grid grid-cols-3 gap-1 md:hidden" aria-hidden="true">
      <span />
      <button type="button" {...hold(0, 1)} className="rounded-lg bg-white/15 p-2.5 text-ivory backdrop-blur">▲</button>
      <span />
      <button type="button" {...turn(1)} className="rounded-lg bg-white/15 p-2.5 text-ivory backdrop-blur">◀</button>
      <button type="button" {...hold(0, -1)} className="rounded-lg bg-white/15 p-2.5 text-ivory backdrop-blur">▼</button>
      <button type="button" {...turn(-1)} className="rounded-lg bg-white/15 p-2.5 text-ivory backdrop-blur">▶</button>
    </div>
  )
}

/** Walk up to a place and it offers itself. */
function Doorstep() {
  const at = useRail((s) => s.at)
  const step = useRail((s) => s.step)
  const walking = useRail((s) => s.walkingTo)
  const choices = useRail((s) => s)
  if (!at || at === step || walking || step === 'coach') return null
  const open = reachable(at, choices)
  return (
    <div className="pointer-events-auto rounded-full bg-umber/85 px-4 py-2 text-sm text-ivory ring-1 ring-white/15 backdrop-blur">
      {open ? (
        <button type="button" onClick={() => rail.set({ step: at })} className="font-semibold">
          Use the {STEP_NAMES[at].toLowerCase()}
        </button>
      ) : (
        <span className="text-ivory/60">{STEP_NAMES[at]}: finish the places before it first</span>
      )}
    </div>
  )
}

/** Back out to the street; coming back in starts at the gates again. */
function BackToCity() {
  return (
    <button
      type="button"
      onClick={() => {
        rail.reset()
        navigateTo('/')
      }}
      className="pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-full bg-umber/85 px-3 py-1.5 text-xs font-semibold text-ivory/85 ring-1 ring-white/15 backdrop-blur transition hover:text-ivory hover:ring-white/40"
    >
      <span aria-hidden="true">←</span> <span className="md:hidden">City</span>
      <span className="hidden md:inline">Back to the city</span>
    </button>
  )
}

/** The /trains page: the station behind, these panels over it. */
export default function TrainsApp() {
  // Leaving clears any pointer cursor the 3D scene left set.
  useEffect(() => () => void (document.body.style.cursor = ''), [])
  useEffect(() => {
    // Escape steps back out of a berth to the whole coach.
    const onKey = (e: KeyboardEvent) => {
      const s = rail.get()
      if (e.key === 'Escape' && s.step === 'coach' && s.coachView === 'berth' && !s.booked) rail.set({ coachView: 'above' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between gap-2 p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] font-body text-ivory sm:p-3 md:p-5">
      <Welcome />
      <header className="relative z-10 flex items-start justify-between gap-2 md:gap-3">
        <Steps />
        <BackToCity />
      </header>
      {/* A phone stacks the thumb pad over a full-width sheet that leaves the top of the screen to
          the station; a wide screen keeps the pad and the panel in opposite corners. */}
      <div className="relative z-10 flex flex-col gap-2 md:flex-row md:items-end md:justify-between md:gap-3">
        <div className="flex flex-row items-end justify-between gap-2 md:flex-col md:items-start md:gap-3">
          <Pad />
          <Doorstep />
        </div>
        <div className="flex max-h-[50dvh] w-full flex-col gap-2 overflow-y-auto overscroll-contain md:max-h-[76dvh] md:w-auto md:gap-3">
          <Counter />
          <Ticket />
        </div>
      </div>
    </div>
  )
}
