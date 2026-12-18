// Everything laid over the terminal: where you are in the journey, what the counter in front of
// you wants, and the boarding pass that follows you through it. The choosing itself happens in
// the scene; these panels say what has been chosen and what is left.

import { useEffect, useMemo, useState } from 'react'
import { navigateTo } from '../app/navigator'
import { bestSeats, cabinPlan, type CabinClass } from './data/cabin'
import { AIRPORTS } from './data/airports'
import { clock, dayKey, flightsOn, span } from './data/flights'
import { BAG_ALLOWANCE, bill, blocking, overweight, reachable, STEPS, STEP_NAMES } from './journey'
import { air, takeFlight, takeSeat, useAir } from './store'
import { liveSource } from './data/live'
import { freeIn, fromPrice } from './world/cabinView'
import { walkTo } from './world/Walker'

const money = (n: number) => `₹${n.toLocaleString('en-IN')}`

/** The rail of counters along the top: where you are, where you have been, where you may go. */
function Rail() {
  const step = useAir((s) => s.step)
  const walking = useAir((s) => s.walkingTo)
  const choices = useAir((s) => s)
  return (
    // On a phone the eight steps are one row: numbers, with only the current step named. A wide
    // screen names them all.
    <nav aria-label="The journey" className="pointer-events-auto flex min-w-0 flex-nowrap items-center gap-1 overflow-x-auto md:flex-wrap md:gap-1.5">
      {STEPS.map((s, i) => {
        const open = reachable(s, choices)
        const now = s === step
        return (
          <button
            key={s}
            type="button"
            disabled={!open || now || walking !== null}
            onClick={() => (['bus', 'cabin'].includes(s) ? air.set({ step: s }) : walkTo(s))}
            aria-current={now ? 'step' : undefined}
            aria-label={`${i + 1}. ${STEP_NAMES[s]}`}
            title={STEP_NAMES[s]}
            className={`shrink-0 rounded-full px-2.5 py-1.5 text-xs font-semibold tracking-wide transition md:px-3 ${
              now
                ? 'bg-ivory text-umber'
                : open
                  ? 'bg-white/10 text-ivory/85 hover:bg-white/20'
                  : 'bg-white/5 text-ivory/35'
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

/** The boarding pass: the running account of the trip, kept in the corner. */
function Pass() {
  const c = useAir((s) => s)
  const sum = useMemo(() => bill(c), [c])
  const [open, setOpen] = useState(false)
  if (!c.flight) return null
  return (
    <aside className="pointer-events-auto w-full rounded-2xl bg-umber/85 p-3 text-ivory ring-1 ring-white/15 backdrop-blur md:w-72 md:p-4">
      {/* On a phone the pass folds to one line — the route and the running total — so it does
          not stand between you and the terminal. */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 text-left md:hidden"
      >
        <span className="font-display text-lg">
          {c.flight.from.code} <span className="text-ivory/40">→</span> {c.flight.to.code}
          {c.seat && <span className="ml-2 text-sm text-aqua">{c.seat}</span>}
        </span>
        <span className="flex items-center gap-2 text-sm tabular-nums">
          {money(sum.total)}
          <span aria-hidden="true" className={`text-ivory/60 transition ${open ? 'rotate-180' : ''}`}>▾</span>
        </span>
      </button>
      <div className={open ? 'mt-2 md:mt-0' : 'hidden md:block'}>
      <p className="text-[11px] uppercase tracking-[0.18em] text-ivory/55">Boarding pass</p>
      <p className="mt-1 font-display text-2xl">
        {c.flight.from.code} <span className="text-ivory/40">→</span> {c.flight.to.code}
      </p>
      <p className="text-sm text-ivory/70">
        {c.flight.number} · {clock(c.flight.departs)} · {span(c.flight.minutes)}
      </p>
      <p className="text-xs text-ivory/50">
        Gate {c.flight.gate} · Stand {c.flight.stand} · {c.flight.aircraft}
      </p>
      {c.seat && <p className="mt-2 text-sm">Seat <strong className="font-semibold text-aqua">{c.seat}</strong></p>}
      <dl className="mt-3 space-y-1 border-t border-white/15 pt-3 text-sm">
        {sum.lines.map((l) => (
          <div key={l.label} className="flex justify-between gap-3">
            <dt className="truncate text-ivory/70">{l.label}</dt>
            <dd className="shrink-0 tabular-nums">{money(l.rupees)}</dd>
          </div>
        ))}
        {sum.discount > 0 && (
          <div className="flex justify-between gap-3 text-aqua">
            <dt>Coupon {c.coupon}</dt>
            <dd className="tabular-nums">−{money(sum.discount)}</dd>
          </div>
        )}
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

/** What the counter in front of you wants, and the way on from it. */


/** What a first visitor is asked to do here, in one line. */
const WHAT_TO_DO: Record<string, string> = {
  ticket: 'Pick two cities, then a departure.',
  baggage: 'Say what the bag weighs, then walk on.',
  food: 'Take something from the hot counter if you want it, or walk on.',
  coupons: 'Try a code if you have one, or walk on.',
  payment: 'Pay, and the gate opens.',
  gate: 'Board the bus waiting at the door.',
  bus: 'Riding out to the aircraft.',
  cabin: 'Pick a seat, or walk the aisle and look first.',
}

/**
 * The welcome, shown once. A visitor who has never been here does not know they are standing in a
 * terminal they can walk, or that everything can be done from the panels instead; one card says
 * both, and never comes back.
 */
function Welcome() {
  const step = useAir((s) => s.step)
  const [shown, setShown] = useState(() => {
    try {
      return window.localStorage.getItem('aura.air.welcomed') !== 'yes'
    } catch {
      return true
    }
  })
  const close = () => {
    setShown(false)
    try {
      window.localStorage.setItem('aura.air.welcomed', 'yes')
    } catch {
      // A browser that refuses to remember simply shows this again next time.
    }
  }
  if (!shown) return null
  return (
    <div className="pointer-events-auto fixed inset-0 z-30 grid place-items-center bg-umber/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl bg-umber p-5 text-ivory ring-1 ring-white/20">
        <h2 className="font-display text-2xl">You are in the terminal</h2>
        <p className="mt-2 text-sm text-ivory/80">
          Eight counters, from the ticket desk to your seat on the aircraft. You can walk between
          them — <b>W A S D</b>, the arrow keys, or drag the floor — but you never have to:
          every choice is also in the panel at the right, and the counters along the top take you
          straight there.
        </p>
        <p className="mt-2 text-sm text-ivory/80">Right now: {WHAT_TO_DO[step] ?? 'Follow the panel on the right.'}</p>
        <button
          type="button"
          onClick={close}
          className="mt-4 w-full rounded-full bg-ivory px-4 py-2 text-sm font-semibold text-umber transition hover:bg-gold-bright"
        >
          Start at the ticket desk
        </button>
      </div>
    </div>
  )
}

/**
 * The desk, in words. Everything here can also be done by walking up to the lit map and the slips
 * on the counter, but nobody should have to find them: a first visitor picks two cities and a
 * departure from this panel and is on their way.
 */
function Desk() {
  const from = useAir((s) => s.from)
  const to = useAir((s) => s.to)
  const day = useAir((s) => s.day)
  const chosen = useAir((s) => s.flight)
  const departures = useMemo(() => (from && to && day ? flightsOn(from, to, day) : []), [from, to, day])
  const pick = (which: 'from' | 'to') => (e: React.ChangeEvent<HTMLSelectElement>) => {
    const code = e.target.value || null
    // Changing either end means the flight that was chosen no longer applies.
    air.set({ [which]: code, flight: null, seat: null, paid: false } as never)
  }
  const field = 'mt-1 w-full rounded-lg bg-black/35 px-2 py-1.5 text-sm text-ivory ring-1 ring-white/15 focus:outline-none focus:ring-aqua/70'
  return (
    <div className="mt-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-[11px] uppercase tracking-wider text-ivory/55">
          From
          <select value={from ?? ''} onChange={pick('from')} className={field}>
            <option value="">Choose a city</option>
            {AIRPORTS.map((a) => (
              <option key={a.code} value={a.code} disabled={a.code === to}>
                {a.city} ({a.code})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[11px] uppercase tracking-wider text-ivory/55">
          To
          <select value={to ?? ''} onChange={pick('to')} className={field}>
            <option value="">Choose a city</option>
            {AIRPORTS.map((a) => (
              <option key={a.code} value={a.code} disabled={a.code === from}>
                {a.city} ({a.code})
              </option>
            ))}
          </select>
        </label>
      </div>

      {from && to && (
        <div className="mt-3">
          <p className="text-[11px] uppercase tracking-wider text-ivory/55">
            {departures.length} departures today
          </p>
          <ul className="mt-1 max-h-44 space-y-1 overflow-y-auto pr-1">
            {departures.map((f) => {
              const mine = chosen?.id === f.id
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => takeFlight(f)}
                    className={`flex w-full items-baseline justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition ${
                      mine ? 'bg-aqua/20 ring-1 ring-aqua/60' : 'bg-white/5 hover:bg-white/15'
                    }`}
                  >
                    <span className="tabular-nums">{clock(f.departs)}</span>
                    <span className="min-w-0 flex-1 truncate text-ivory/70">
                      {f.airline.code} {f.number} · {span(f.minutes)}
                    </span>
                    <span className="tabular-nums font-semibold">{money(f.fare)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

function Counter() {
  const c = useAir((s) => s)
  const step = c.step
  const stop = blocking(step, c)
  const over = overweight(c)
  const next = STEPS[STEPS.indexOf(step) + 1] ?? null
  const canGo = step === 'baggage' ? true : stop === null
  // Folded on a phone, to give the picture back; it opens again at the next counter.
  const [folded, setFolded] = useState<string | null>(null)
  const shut = folded === step
  return (
    <section className="pointer-events-auto w-full rounded-2xl bg-umber/85 p-3 text-ivory ring-1 ring-white/15 backdrop-blur md:w-80 md:p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg md:text-xl">{STEP_NAMES[step]}</h2>
          <p className="text-[11px] uppercase tracking-wider text-aqua/80">{WHAT_TO_DO[step] ?? ''}</p>
        </div>
        <button
          type="button"
          onClick={() => setFolded(shut ? null : step)}
          aria-expanded={!shut}
          aria-label={shut ? 'Show the counter' : 'Fold the counter away'}
          className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-ivory/80 md:hidden"
        >
          {shut ? 'Show' : 'Hide'}
        </button>
      </div>
      <div className={shut ? 'hidden md:block' : ''}>
      {step === 'ticket' && (
        <>
          <p className="mt-1 text-sm text-ivory/75">
            {!c.from || !c.to
              ? 'The lit map on the desk in front of you does the same thing.'
              : c.flight
                ? `${c.flight.airline.code} ${c.flight.number} at ${clock(c.flight.departs)}. Pick another, or walk on.`
                : 'Pick a departure below, or take a slip off the desk.'}
          </p>
          <Desk />
        </>
      )}
      {step === 'baggage' && (
        <>
          <p className="mt-1 text-sm text-ivory/75">Your bag weighs {c.bagKg.toFixed(1)} kg. {BAG_ALLOWANCE + c.bagExtra} kg is included.</p>
          <label className="mt-3 block text-xs uppercase tracking-wider text-ivory/55">
            What is in the bag
            <input
              type="range"
              min={4}
              max={38}
              step={0.5}
              value={c.bagKg}
              onChange={(e) => air.set({ bagKg: Number(e.target.value), paid: false })}
              className="mt-1 w-full accent-aqua"
            />
          </label>
          {over > 0 ? (
            <p className="mt-1 text-sm text-marigold">{over} kg over. Press a weight band on the desk, or pay {money(Math.round(over * 525))} at the gate.</p>
          ) : (
            <p className="mt-1 text-sm text-aqua">It goes through as it is.</p>
          )}
          <button
            type="button"
            onClick={() => {
              air.set({ belt: true })
              window.setTimeout(() => air.set({ belt: false }), 4000)
            }}
            className="mt-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
          >
            Send it down the belt
          </button>
        </>
      )}
      {step === 'ticket' && <Source />}
      {step === 'food' && (
        <p className="mt-1 text-sm text-ivory/75">
          {c.meals.length ? `${c.meals.length} on the tray. Take more, or walk on.` : 'Take what you want off the hot counter. Nothing is required.'}
        </p>
      )}
      {step === 'coupons' && (
        <p className="mt-1 text-sm text-ivory/75">
          {c.coupon ? `${c.coupon} is on the booking.` : 'Turn a card over to see what it saves. Only one can be used.'}
        </p>
      )}
      {step === 'payment' && (
        <>
          <p className="mt-1 text-sm text-ivory/75">
            {c.paid ? 'Paid. The receipt is printing.' : `${money(bill(c).total)} to pay. Tap the card on the terminal.`}
          </p>
          {/* The card reader on the counter is a small thing to hit; this does the same. */}
          {!c.paid && (
            <button
              type="button"
              disabled={c.tapping}
              onClick={() => {
                air.set({ tapping: true })
                window.setTimeout(() => air.set({ tapping: false, paid: true }), 1400)
              }}
              className="mt-2 w-full rounded-full bg-aqua/20 px-4 py-2 text-sm font-semibold text-aqua transition hover:bg-aqua/30 disabled:opacity-50"
            >
              {c.tapping ? 'Reading…' : 'Tap the card'}
            </button>
          )}
        </>
      )}
      {step === 'gate' && (
        <p className="mt-1 text-sm text-ivory/75">
          {c.busHere ? 'The bus is at the gate with its doors open.' : c.paid ? 'The bus is on its way round.' : 'Pay at the counter before you board.'}
        </p>
      )}
      {step === 'bus' && <p className="mt-1 text-sm text-ivory/75">Riding out to stand {c.flight?.stand}.</p>}
      {step === 'cabin' && <SeatPanel />}
      {stop && step !== 'cabin' && <p className="mt-3 text-xs text-marigold">{stop}</p>}
      {next && step !== 'cabin' && (
        <button
          type="button"
          disabled={!canGo || c.walkingTo !== null}
          onClick={() => (next === 'bus' || next === 'cabin' ? air.set({ step: next }) : walkTo(next))}
          className="mt-3 w-full rounded-full bg-ivory px-4 py-2 text-sm font-semibold text-umber transition disabled:opacity-40"
        >
          {next === 'bus' ? 'Board the bus' : next === 'cabin' ? 'Climb aboard' : `On to the ${STEP_NAMES[next].toLowerCase()}`}
        </button>
      )}
      </div>
    </section>
  )
}

/** Choosing a seat on board: the classes, what is left in each, and what the seat costs. */
function SeatPanel() {
  const flight = useAir((s) => s.flight)
  const chosen = useAir((s) => s.seat)
  const view = useAir((s) => s.cabinView)
  const klassId = useAir((s) => s.klass)
  const beside = useAir((s) => s.beside)
  const booked = useAir((s) => s.booked)
  const plan = useMemo(() => (flight ? cabinPlan(flight) : null), [flight])
  if (!plan) return <p className="mt-1 text-sm text-ivory/75">No flight chosen yet.</p>
  const seat = chosen ? plan.seats.find((s) => s.id === chosen) : null
  const klass = seat ? plan.classes.find((k) => k.id === seat.klass) : null
  // The next class up, for the upgrade that takes you into the suite.
  const above = seat ? plan.classes[plan.classes.findIndex((k) => k.id === seat.klass) - 1] : plan.classes[plan.classes.length - 1]
  const sit = (id: CabinClass['id']) => {
    const best = bestSeats(plan, id, 1)[0]
    if (best) takeSeat(best.id, best.rupees, id)
  }
  // Looking inside a class, rather than taking a seat in it: the same thing tapping the class in
  // the aircraft does.
  const lookIn = (id: CabinClass['id']) => air.set({ klass: id, cabinView: 'class', overClass: null })
  const inClass = view === 'class' ? plan.classes.find((k) => k.id === klassId) ?? null : null
  const besideSeat = beside ? plan.seats.find((s) => s.id === beside) ?? null : null
  const free = inClass ? plan.seats.filter((s) => s.klass === inClass.id && !s.taken) : []
  return (
    <div className="mt-1">
      <p className="text-sm text-ivory/75">
        {view === 'seat'
          ? 'This is the view from your seat. Book it, or go back out and try another.'
          : view === 'walk'
            ? 'Walk the aisle: W A S D or the arrows, drag to turn. Stop beside a seat to take it.'
            : view === 'class'
              ? 'Tap a seat in the aircraft, or pick one from the list below.'
              : 'The roof is glass. Hover a class to see what it costs, then tap one to look inside it.'}
      </p>
      <ul className="mt-3 space-y-1 text-sm">
        {plan.classes.map((k) => {
          const free = freeIn(plan, k.id)
          return (
            <li key={k.id}>
              <button
                type="button"
                disabled={!free}
                onClick={() => lookIn(k.id)}
                onPointerEnter={() => air.set({ overClass: k.id })}
                onPointerLeave={() => air.get().overClass === k.id && air.set({ overClass: null })}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition ${
                  seat?.klass === k.id ? 'bg-white/15 font-semibold text-aqua' : free ? 'hover:bg-white/10 text-ivory/80' : 'text-ivory/35'
                }`}
              >
                <span>{k.name}</span>
                <span className="text-xs tabular-nums text-ivory/55">
                  {free ? `${free} free · from ${money(fromPrice(plan, k.id))}` : 'full'}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {view === 'walk' && (
        <div className="mt-3 rounded-xl bg-white/10 p-3">
          {besideSeat ? (
            <>
              <p className="font-display text-lg">
                Seat {besideSeat.id} <span className="text-sm font-normal text-ivory/60">· {plan.classes.find((k) => k.id === besideSeat.klass)?.name}</span>
              </p>
              <p className="text-xs text-ivory/65">
                {[besideSeat.window && 'window', besideSeat.aisle && 'aisle', besideSeat.legroom && 'extra legroom'].filter(Boolean).join(' · ') || 'middle seat'}
                {' · '}
                {money(besideSeat.rupees)}
              </p>
              <button
                type="button"
                onClick={() => takeSeat(besideSeat.id, besideSeat.rupees, besideSeat.klass)}
                className="mt-2 w-full rounded-full bg-ivory px-4 py-2 text-sm font-semibold text-umber"
              >
                Sit in {besideSeat.id}
              </button>
            </>
          ) : (
            <p className="text-sm text-ivory/70">Walk down the aisle until you are beside a free seat.</p>
          )}
          <button
            type="button"
            onClick={() => air.set({ cabinView: 'above', beside: null, over: null })}
            className="mt-2 w-full rounded-full border border-ivory/25 px-4 py-2 text-xs font-semibold text-ivory/80 hover:border-ivory/50"
          >
            Step back out and see the whole aircraft
          </button>
        </div>
      )}
      {/* Every free seat in the class you are looking at, for choosing one without aiming at it. */}
      {inClass && (
        <div className="mt-3 rounded-xl bg-white/5 p-2">
          <div className="flex items-center justify-between px-1 pb-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-ivory/60">{inClass.name} · {free.length} free</p>
            <button type="button" onClick={() => sit(inClass.id)} className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/20">
              Best seat
            </button>
          </div>
          <div className="flex max-h-32 flex-wrap gap-1 overflow-y-auto">
            {free.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => takeSeat(s.id, s.rupees, s.klass)}
                onPointerEnter={() => air.set({ over: s.id })}
                onPointerLeave={() => air.get().over === s.id && air.set({ over: null })}
                title={`${money(s.rupees)}${s.window ? ' · window' : s.aisle ? ' · aisle' : ''}${s.legroom ? ' · extra legroom' : ''}`}
                className={`rounded-md px-1.5 py-1 text-[11px] font-semibold tabular-nums transition ${
                  s.id === chosen ? 'bg-aqua text-umber' : s.window ? 'bg-white/15 text-ivory hover:bg-white/25' : 'bg-white/5 text-ivory/70 hover:bg-white/15'
                }`}
              >
                {s.id}
              </button>
            ))}
          </div>
          <p className="mt-1.5 px-1 text-[11px] text-ivory/45">The brighter ones are at a window.</p>
        </div>
      )}
      {view !== 'walk' && (
        <button
          type="button"
          onClick={() => air.set({ cabinView: 'walk', sitting: null })}
          className="mt-3 w-full rounded-full bg-aqua/20 px-4 py-2 text-sm font-semibold text-aqua transition hover:bg-aqua/30"
        >
          Walk the aisle
        </button>
      )}
      {seat ? (
        <div className="mt-3 rounded-xl bg-white/10 p-3">
          <p className="font-display text-lg">
            Seat {seat.id} <span className="text-sm font-normal text-ivory/60">· {klass?.name}</span>
          </p>
          <p className="text-xs text-ivory/65">
            {[seat.window && 'window', seat.aisle && 'aisle', seat.legroom && 'extra legroom'].filter(Boolean).join(' · ') || 'middle seat'}
          </p>
          <p className="mt-1 text-sm">{money(seat.rupees)}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => air.set({ cabinView: view === 'seat' ? 'above' : 'seat', sitting: view === 'seat' ? null : seat.id })}
              className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
            >
              {view === 'seat' ? 'See the whole aircraft' : 'Sit in it'}
            </button>
            {above && freeIn(plan, above.id) > 0 && (
              <button
                type="button"
                onClick={() => sit(above.id)}
                className="rounded-full bg-marigold/20 px-3 py-1.5 text-xs font-semibold text-marigold hover:bg-marigold/30"
              >
                Upgrade to {above.name}
              </button>
            )}
            <button
              type="button"
              disabled={booked}
              onClick={() => air.set({ booked: true, paid: true })}
              className="rounded-full bg-ivory px-3 py-1.5 text-xs font-semibold text-umber disabled:opacity-40"
            >
              {booked ? 'Booked' : 'Book this seat'}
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

/** The thumb pad, for walking the concourse on a touchscreen. */
function Pad() {
  const step = useAir((s) => s.step)
  if (step === 'bus' || step === 'cabin') return null
  const set = (x: number, y: number) => air.set({ pad: { x, y } })
  const hold = (x: number, y: number) => ({
    onPointerDown: () => set(x, y),
    onPointerUp: () => set(0, 0),
    onPointerLeave: () => set(0, 0),
    onPointerCancel: () => set(0, 0),
  })
  return (
    <div className="pointer-events-auto grid grid-cols-3 gap-1 md:hidden" aria-hidden="true">
      <span />
      <button type="button" {...hold(0, 1)} className="rounded-lg bg-white/15 p-2.5 text-ivory backdrop-blur">▲</button>
      <span />
      <button type="button" onPointerDown={() => air.set({ turn: 1 })} onPointerUp={() => air.set({ turn: 0 })} onPointerLeave={() => air.set({ turn: 0 })} className="rounded-lg bg-white/15 p-2.5 text-ivory backdrop-blur">◀</button>
      <button type="button" {...hold(0, -1)} className="rounded-lg bg-white/15 p-2.5 text-ivory backdrop-blur">▼</button>
      <button type="button" onPointerDown={() => air.set({ turn: -1 })} onPointerUp={() => air.set({ turn: 0 })} onPointerLeave={() => air.set({ turn: 0 })} className="rounded-lg bg-white/15 p-2.5 text-ivory backdrop-blur">▶</button>
    </div>
  )
}

/** Walk up to a counter and it offers itself. */
function Doorstep() {
  const at = useAir((s) => s.at)
  const step = useAir((s) => s.step)
  const walking = useAir((s) => s.walkingTo)
  const choices = useAir((s) => s)
  if (!at || at === step || walking) return null
  const open = reachable(at, choices)
  return (
    <div className="pointer-events-auto rounded-full bg-umber/85 px-4 py-2 text-sm text-ivory ring-1 ring-white/15 backdrop-blur">
      {open ? (
        <button type="button" onClick={() => air.set({ step: at })} className="font-semibold">
          Use the {STEP_NAMES[at].toLowerCase()}
        </button>
      ) : (
        <span className="text-ivory/60">{STEP_NAMES[at]} — finish the counters before it first</span>
      )}
    </div>
  )
}

/**
 * The end of the journey: what was booked, and the walk back out to the street. It leaves by
 * itself after a few seconds, so the booking does not end on a screen with nowhere to go — the
 * count is shown, and either button ends it sooner.
 */
function Booked() {
  const flight = useAir((s) => s.flight)
  const seat = useAir((s) => s.seat)
  const total = useMemo(() => bill(air.get()).total, [])
  const [left, setLeft] = useState(8)
  const [holding, setHolding] = useState(false)
  useEffect(() => {
    if (holding) return
    if (left <= 0) {
      air.reset()
      navigateTo('/')
      return
    }
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => window.clearTimeout(t)
  }, [left, holding])
  return (
    <div className="mt-3 rounded-xl bg-aqua/15 p-3 ring-1 ring-aqua/40">
      <p className="font-display text-lg text-aqua">Booked</p>
      <p className="mt-0.5 text-sm text-ivory/80">
        {flight?.number} · {flight?.from.city} to {flight?.to.city} · seat {seat} · {money(total)}
      </p>
      <p className="mt-1 text-xs text-ivory/55">
        {holding ? 'Staying aboard. Leave when you are ready.' : `Back to the city in ${left}s.`}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            air.reset()
            navigateTo('/')
          }}
          className="rounded-full bg-ivory px-3 py-1.5 text-xs font-semibold text-umber"
        >
          Back to the city now
        </button>
        {!holding && (
          <button
            type="button"
            onClick={() => setHolding(true)}
            className="rounded-full border border-ivory/25 px-3 py-1.5 text-xs font-semibold text-ivory/80 hover:border-ivory/50"
          >
            Stay aboard
          </button>
        )}
      </div>
    </div>
  )
}

/** Where the flights on the board came from: a real timetable, or the terminal's own invention. */
function Source() {
  if (!liveSource) {
    return (
      <p className="mt-2 text-[11px] leading-snug text-ivory/45">
        These flights are invented — steady for a route and a date, but not real. Run
        <code className="mx-1 rounded bg-white/10 px-1">npm run sync:flights</code>
        for the real timetable.
      </p>
    )
  }
  const when = new Date(liveSource.fetched)
  return (
    <p className="mt-2 text-[11px] leading-snug text-ivory/45">
      Real schedules from {liveSource.source}, for {liveSource.on}, read{' '}
      {when.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}.
    </p>
  )
}

/** The way out, from anywhere in the journey: back to the street outside the shop. */
function BackToCity({ tone = 'quiet' }: { tone?: 'quiet' | 'loud' }) {
  const leave = () => {
    // The journey is left behind: coming back in starts at the ticket desk again.
    air.reset()
    navigateTo('/')
  }
  return tone === 'loud' ? (
    <button type="button" onClick={leave} className="pointer-events-auto w-full rounded-full bg-ivory px-4 py-2 text-sm font-semibold text-umber transition hover:bg-gold-bright">
      Back to the city
    </button>
  ) : (
    <button
      type="button"
      onClick={leave}
      className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-umber/85 px-3 py-1.5 text-xs font-semibold text-ivory/85 ring-1 ring-white/15 backdrop-blur transition hover:text-ivory hover:ring-white/40"
    >
      <span aria-hidden="true">←</span> <span className="md:hidden">City</span>
      <span className="hidden md:inline">Back to the city</span>
    </button>
  )
}

/**
 * The ride out to the aircraft is filmed: black bars close in top and bottom, to a widescreen
 * frame, and open again once you are aboard.
 */
function Letterbox() {
  const step = useAir((s) => s.step)
  const on = step === 'bus'
  const bar = 'pointer-events-none fixed inset-x-0 h-[11vh] bg-black transition-transform duration-1000 ease-out motion-reduce:transition-none'
  // Drawn under the controls (which sit a layer above), over the picture.
  return (
    <>
      <div aria-hidden="true" className={`${bar} top-0 ${on ? 'translate-y-0' : '-translate-y-full'}`} />
      <div aria-hidden="true" className={`${bar} bottom-0 ${on ? 'translate-y-0' : 'translate-y-full'}`} />
    </>
  )
}

export default function FlightsApp() {
  const day = useAir((s) => s.day)
  useEffect(() => {
    if (!day) air.set({ day: dayKey() })
  }, [day])
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between gap-2 p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] font-body text-ivory sm:p-3 md:p-5">
      <Letterbox />
      <Welcome />
      <header className="relative z-10 flex items-start justify-between gap-2 md:gap-3">
        <Rail />
        <BackToCity />
      </header>
      {/* A phone stacks the thumb pad over a full-width sheet that leaves the top half of the
          screen to the terminal; a wide screen keeps the pad and the panel in opposite corners. */}
      <div className="relative z-10 flex flex-col gap-2 md:flex-row md:items-end md:justify-between md:gap-3">
        <div className="flex flex-row items-end justify-between gap-2 md:flex-col md:items-start md:gap-3">
          <Pad />
          <Doorstep />
        </div>
        <div className="flex max-h-[50dvh] w-full flex-col gap-2 overflow-y-auto overscroll-contain md:max-h-[76dvh] md:w-auto md:gap-3">
          <Counter />
          <Pass />
        </div>
      </div>
    </div>
  )
}
