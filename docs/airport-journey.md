# The airport journey

A gamified, walk-through booking for flights. The visitor never fills in a form: every step is a
counter in a 3D terminal, and the thing they touch *is* the control.

## The route through the terminal

| # | Place | What the visitor does | Store it writes |
|---|-------|----------------------|-----------------|
| 1 | **Ticket counter** | Picks *from* and *to* on a lit route table, then takes a boarding-pass slip off the desk for a departure time | `trip`, `flight` |
| 2 | **Baggage counter** | Drops the bag on the scale, watches the needle; adds weight bands if it is over | `bags` |
| 3 | **Food counter** | Picks meals off the hot counter; they land on a tray | `meals` |
| 4 | **Coupons counter** | Turns over coupon cards; one can be applied | `coupon` |
| 5 | **Payment counter** | Taps the card on the terminal; the receipt prints | `paid` |
| 6 | **Gate** | Waits in the gate lounge while the board counts down; the bus pulls in | `boarding` |
| 7 | **Apron bus** | Rides across the apron to the aircraft | `riding` |
| 8 | **Cabin** | Sees the whole aircraft with its roof turned to glass, picks a class or a seat, flies into it, looks out of its window, books | `seat`, `booked` |

Each step unlocks the next; earlier steps stay reachable so a choice can be changed, and the
running total follows the visitor on a hand-held boarding pass.

## Pieces

```
src/air/
  data/airports.ts     real Indian airports: code, city, name, lat/lng
  data/flights.ts      deterministic flights for a route and date: times, aircraft, fares
  data/cabin.ts        seat map per aircraft: classes, pitch, which seats are taken
  journey.ts           PURE: the step machine, what each step needs, the bill   <- tested
  store.ts            the journey store (useSyncExternalStore, like the cinema's)
  FlightsApp.tsx      the /flights pages: a thin panel over each counter
  ui/                 boarding pass, counter panels, walk pad
  world/
    TerminalWorld.tsx   the concourse: floor, roof, glass wall, all eight places
    counters.tsx        the desks, their props and their animations
    RouteTable.tsx      the lit map the trip is chosen on
    GateWorld.tsx       gate lounge, apron window, the bus arriving
    BusRide.tsx         the drive across the apron
    CabinWorld.tsx      the aircraft, its glass roof, its classes and its seats
    cabinView.ts        PURE: the three ways of looking at the cabin                 <- tested
    airfield.tsx        runway, taxiway, stands, aircraft outside the glass
    walk.ts             where the visitor stands, and the guided walk between counters
```

## How it moves

- **Walking** is first person: WASD / drag-look / thumb pad, the same controls as the cinema
  district, with wall sliding so you cannot leave the concourse.
- **Guided walk**: finishing a counter plays a short move to the next one, so nobody hunts for it.
  Reduced motion jumps instead.
- **The animation** is the terminal being alive: boards flipping, bags riding the belt, the scale
  needle settling, the card terminal flashing, the bus doors, the jet outside pushing back.
- Every world renders `<Ready />` on its first frame, so the curtain never strands the visitor.

## Choosing a seat

The cabin is not a grid of little squares. The aircraft is first seen whole, from above the cloud
deck, with its roof turned to glass so the inside shows through:

- **Hovering a class** lights that stretch of the cabin and stands its name and lowest fare over it,
  with how many seats are left.
- **Tapping a class** flies the camera down into the best free seat in it; tapping a seat back flies
  into that seat instead.
- **From the seat** you look out of its own window at the sky, before paying for it. A middle seat
  looks at the seat beside it, which is the point.
- **Upgrading** moves you a class forward; first class is a suite with walls, a flat bed and a
  screen rather than a seat.
- **Going back out** returns to the whole aircraft, and the roof clears again.

The camera's three positions are worked out in `cabinView.ts`, away from the scene, so the framing
can be checked: that the whole aircraft fits in the first frame, that each class shot is aimed at
its own class, and that sitting in a seat really puts your eyes in that seat, looking out of its
own side of the aircraft.
