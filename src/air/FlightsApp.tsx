// Everything laid over the terminal: where you are in the journey, what the counter in front of
// you wants, and the boarding pass that follows you through it. The choosing itself happens in
// the scene; these panels say what has been chosen and what is left.

import { useEffect, useMemo } from 'react'
import { bestSeats, cabinPlan, type CabinClass } from './data/cabin'
import { clock, dayKey, span } from './data/flights'
import { BAG_ALLOWANCE, bill, blocking, overweight, reachable, STEPS, STEP_NAMES } from './journey'
import { air, takeSeat, useAir } from './store'
import { freeIn, fromPrice } from './world/cabinView'
import { walkTo } from './world/Walker'

const money = (n: number) => `₹${n.toLocaleString('en-IN')}`

/** The rail of counters along the top: where you are, where you have been, where you may go. */
function Rail() {
  const step = useAir((s) => s.step)
  const walking = useAir((s) => s.walkingTo)
  const choices = useAir((s) => s)
  return (
    <nav aria-label="The journey" className="pointer-events-auto flex flex-wrap items-center gap-1.5">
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
            className={`rounded-full px-3 py-1.5 text-xs font-semibold tracking-wide transition ${
              now
                ? 'bg-ivory text-umber'
                : open
                  ? 'bg-white/10 text-ivory/85 hover:bg-white/20'
                  : 'bg-white/5 text-ivory/35'
            }`}
          >
            <span className="mr-1.5 opacity-60">{i + 1}</span>
            {STEP_NAMES[s]}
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
  if (!c.flight) return null
  return (
    <aside className="pointer-events-auto w-72 rounded-2xl bg-umber/85 p-4 text-ivory ring-1 ring-white/15 backdrop-blur">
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
    </aside>
  )
}

/** What the counter in front of you wants, and the way on from it. */
function Counter() {
  const c = useAir((s) => s)
  const step = c.step
  const stop = blocking(step, c)
  const over = overweight(c)
  const next = STEPS[STEPS.indexOf(step) + 1] ?? null
  const canGo = step === 'baggage' ? true : stop === null
  return (
    <section className="pointer-events-auto w-80 rounded-2xl bg-umber/85 p-4 text-ivory ring-1 ring-white/15 backdrop-blur">
      <h2 className="font-display text-xl">{STEP_NAMES[step]}</h2>
      {step === 'ticket' && (
        <p className="mt-1 text-sm text-ivory/75">
          {!c.from
            ? 'Tap a city on the lit map to say where you are flying from.'
            : !c.to
              ? `Flying from ${c.from}. Tap where you are going.`
              : c.flight
                ? 'Pick another slip to change your flight, or walk on.'
                : 'Take a slip off the desk to choose a departure.'}
        </p>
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
        <p className="mt-1 text-sm text-ivory/75">
          {c.paid ? 'Paid. The receipt is printing.' : `${money(bill(c).total)} to pay. Tap the card on the terminal.`}
        </p>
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
    </section>
  )
}

/** Choosing a seat on board: the classes, what is left in each, and what the seat costs. */
function SeatPanel() {
  const flight = useAir((s) => s.flight)
  const chosen = useAir((s) => s.seat)
  const view = useAir((s) => s.cabinView)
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
  return (
    <div className="mt-1">
      <p className="text-sm text-ivory/75">
        {view === 'seat'
          ? 'This is the view from your seat. Book it, or go back out and try another.'
          : 'The roof is glass. Hover a class to see what it costs, then tap to fly into its best seat.'}
      </p>
      <ul className="mt-3 space-y-1 text-sm">
        {plan.classes.map((k) => {
          const free = freeIn(plan, k.id)
          return (
            <li key={k.id}>
              <button
                type="button"
                disabled={!free}
                onClick={() => sit(k.id)}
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
      {booked && (
        <p className="mt-3 text-sm font-semibold text-aqua">
          Booked. {flight?.number} · seat {chosen} · {money(bill(air.get()).total)}
        </p>
      )}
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
      <button type="button" {...hold(0, 1)} className="rounded-lg bg-white/15 p-3 text-ivory backdrop-blur">▲</button>
      <span />
      <button type="button" onPointerDown={() => air.set({ turn: 1 })} onPointerUp={() => air.set({ turn: 0 })} onPointerLeave={() => air.set({ turn: 0 })} className="rounded-lg bg-white/15 p-3 text-ivory backdrop-blur">◀</button>
      <button type="button" {...hold(0, -1)} className="rounded-lg bg-white/15 p-3 text-ivory backdrop-blur">▼</button>
      <button type="button" onPointerDown={() => air.set({ turn: -1 })} onPointerUp={() => air.set({ turn: 0 })} onPointerLeave={() => air.set({ turn: 0 })} className="rounded-lg bg-white/15 p-3 text-ivory backdrop-blur">▶</button>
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

export default function FlightsApp() {
  const day = useAir((s) => s.day)
  useEffect(() => {
    if (!day) air.set({ day: dayKey() })
  }, [day])
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 font-body text-ivory md:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <Rail />
      </header>
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-3">
          <Pad />
          <Doorstep />
        </div>
        <div className="flex max-h-[76dvh] flex-col gap-3 overflow-y-auto">
          <Counter />
          <Pass />
        </div>
      </div>
    </div>
  )
}
