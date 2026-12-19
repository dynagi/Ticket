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
  data/live.ts         real schedules from `npm run sync:flights`, when they have been fetched
  data/cabin.ts        seat map per aircraft: classes, pitch, which seats are taken
  journey.ts           PURE: the step machine, what each step needs, the bill     <- journey.test.ts
  journey.test.ts      the steps open in order, overweight bags, coupon thresholds
  store.ts             the journey store (useSyncExternalStore, like the cinema's)
  FlightsApp.tsx       the /flights page: the step rail, the counter panel, the boarding pass,
                       the thumb pad and the welcome card, all in this one file
  world/
    AirWorlds.tsx      which world is showing: the terminal, the ride out, or the cabin
    TerminalWorld.tsx  the concourse: floor, roof, glass walls, the crowd, the stands outside
    terminal.ts        PURE: the hall's size, where each desk stands, collisions, guided routes
    counters.tsx       the desks, their props and their animations, the route map among them
    gate.tsx           the gate lounge, its countdown board, and the bus pulling up
    ride.ts            PURE: the bus's drive across the apron and the camera riding with it
    apron.ts           PURE: stand positions and aircraft sizes, so the door is where the bus stops
    airfield.tsx       runway, taxiway, stands, aircraft outside the glass
    aero.ts            the shapes an airliner is cut from, shared by every aircraft
    CabinWorld.tsx     the aircraft, its glass roof, its classes and its seats
    cabinView.ts       PURE: the ways of looking at the cabin (above, class, seat, walk)
    cabinWalk.ts       PURE: where you can stand in the aisle and which seat you are beside
    CabinWalker.tsx    walking the aisle
    Walker.tsx         walking the concourse, and the guided walk between counters
    chase.ts           PURE: the third-person camera behind the traveller
    traveller.tsx      the figure you follow (the station uses it too)
    parts.tsx          B, C, Words, Reveal: the boxes, cylinders and signs it is built from
    mats.ts            the terminal's materials and painted textures
    sky.tsx            the dusk sky and the environment map made from it
    budget.ts          how much each kind of device is given to draw
    staged.ts          building the world a wave a frame
    lens.ts            widening the lens on a phone held upright
```

## How it moves

- **Walking** is third person, over the traveller's shoulder (see below): WASD / drag-look / thumb
  pad, the same controls as the cinema district, with wall sliding so you cannot leave the concourse.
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

## Third person

Nothing in the journey is seen through the traveller's own eyes. You watch them from behind:

- **The concourse.** `src/air/world/chase.ts` works out the shot — 4.6 m behind the traveller, 2.5 m
  up, aimed 2.4 m in front of them at head height. The boom shortens in 0.4 m steps whenever the
  point behind them is somewhere a person could not stand (a wall, a counter, a planter), and
  collapses to nothing in a tight corner, where the traveller is hidden rather than shown inside
  out. `Walker.tsx` draws the traveller: coat, head, swinging legs and arms, a case wheeled along.
- **The apron.** `rideCamera` in `ride.ts` trails the bus from 11 m back and 5.4 m up, swinging from
  side-on at the kerb to straight behind it by the time it parks, so the arrival looks along the bus
  at the aircraft.
- **The cabin.** `seatShot` sits just behind and above the chosen seat, off the aisle side, so you
  see the traveller sitting in it with the window beyond; `Sitter` in `CabinWorld.tsx` puts them
  there.

## Artwork

Textures are painted in code and stay that way by default. `npm run art` paints over them with
Nano Banana (Gemini's image model): prompts in `art/manifest.json`, pictures into `public/art`,
picked up by `artImage` in `src/scene/generatedArt.ts`. A missing PNG is simply never used, so the
site runs the same with no art folder and no API key. Needs `GEMINI_API_KEY` in `.env`, which
is git-ignored; the PNGs are committed so nobody else needs a key.

## How it looks

The terminal is set at dusk, because warm light on polished stone flatters a scene built out of
boxes.

- `sky.tsx` paints a graded evening sky (shader dome, no texture fetched) and renders the same
  gradient once into a cube map with `PMREMGenerator`, which becomes `scene.environment`. That is
  what the brass, the steel and the glass are reflecting. A city stands on the horizon beyond the
  grass.
- The light is one low golden sun coming in across the apron at 2.6, a cool fill from the entrance
  end, and a quiet hemisphere. The hall's own light comes from brass rings hung down the centre, a
  cove running the length of both walls, and a warm downlight at every counter.
- The floor is `MeshReflectorMaterial` on a desktop and the plain painted stone elsewhere, so the
  hall stands upside down in it only where there is a GPU to spare. The texture under it is warm
  cream slabs with a dark inlay band edged in brass down the walkway.
- Counters carry a brass edge under the stone top, a kick rail at the foot and a brass surround on
  the hanging sign. The planters have brass bands and a palm each.

## The aircraft

`aero.ts` holds the shapes, so the jets on the apron and the one you board are the same aeroplane:

- `fuselageGeometry` lathes a half-profile — a rounded nose, a straight tube and a finer tail cone —
  and lays it along z with the nose at +z.
- `wingGeometry` builds a planform from a `Shape`: long root chord, short tip chord, swept back as
  it goes out. The same function cuts the wings, the tailplane and the fin.
- On top of those: engines on pylons with an inlet ring, a spinner and a dark fan face, nose gear
  and the main bogies, a cheatline and a trim line, lit cabin windows down both sides, a flight deck,
  door outlines, a red beacon that pulses and wingtip strobes that double-flash with navigation
  lights — red to port, green to starboard.

### True size: the jumbo

Every scheduled flight is a **Boeing 747-200**, built at its real dimensions in `apron.ts`
(`SHAPES.jumbo`): 70.6 m long, a 6.5 m fuselage, 59.6 m across the wings, the centre line 5.65 m
off the ground and the first door 4.6 m up. On top of the tube sits the upper deck's hump, with the
flight deck glazed into its sloping front; there are four engines, two to a wing; there are no
winglets, and the fin stands about 20 m high. The windows run at their real pitch of half a metre, with
five doors a side, merged into one geometry each so a hundred panes are one draw.

A live flight whose type the source names keeps it: a known single-aisle (A320, 737, ATR) parks as
`SHAPES.narrow`, an A320 at its own true size, and boards into a 3-3 cabin.

The apron has **three stands** (`STAND_COUNT` in `flights.ts`), spaced a jumbo's span plus eight
metres apart. They are set back so that a nose stops 16 m short of the terminal, which leaves room
for the bus lane across in front of them. The bus drives down the aircraft's left side, ahead of
the wing, to the foot of the steps at the first door (`doorAt`, `busStopAt`). The ride check walks
every path to prove it never passes through a fuselage or under a wing. Air bridges reach from the
glass out to that same door, at its height.

The real Sketchfab models were looked at and not used. The 747-200 needs a Sketchfab login to
download and carries a CC-BY credit; the economy interior has no download and no licence, and at
1.9 million triangles it would be too heavy for a browser anyway. They served as references for
proportions and style.

## The cabin, built to the reel

The reel this is modelled on (instagram.com/reel/Df5LH0-RKTx) is behind a login, so its frames were
never available: what follows was built from its caption, which describes a 3D aircraft above the
clouds, a roof that turns to glass, each class lighting up with its price, one tap flying you into
a seat, the view out of your own window before you pay, and an upgrade into a first-class suite and
then "The Residence".

- **Above the clouds.** A shader sky, a sun with its glare, and two decks of cloud that slide aft,
  which is what makes the aircraft look as though it is flying rather than parked in a void.
- **The glass roof.** `roofGlass(view)` lerps the roof's opacity: see-through from outside, solid
  once you are in a seat.
- **A class is a lit stretch of the aircraft**, not a label: a band of light along the floor and
  along the bins in the class's own colour, a divider across the cabin at its front, and its name,
  its "from" price and how many seats are left standing over it. Hovering lights it.
- **Tapping a class flies you into it**; tapping a seat sits you in it. The lid that catches a tap
  on a whole class only exists in the overhead view, or it would swallow every tap meant for a seat.
- **The 747's cabin** is 3-4-3 in economy (rows 16-44), 2-4-2 in premium, 2-3-2 in business and
  1-2-1 in first: 372 seats in a cabin 6.1 m wide. Inside are lined walls, a window every half
  metre at a seated passenger's eye height, bins over the window seats and, on the wide cabin, over
  the middle block, a ceiling 2.5 m up, and a purple mood strip under the bins. The ceiling and the
  middle bins appear only once you are inside; from above they would hide the seats.
- **Seats** follow a modern full-service economy cabin: rounded aubergine cushions, a cream cover
  on the headrest, a shell behind with a tray table, armrests and a leg frame, drawn as seven
  instanced meshes. The cushions and the shell carry the seat's state — aubergine is free, grey is
  taken, aqua is yours, amber is under the pointer — so a seat reads from the front or from
  the row behind. All three take clicks.
- **The Residence** is a room in the nose, ahead of the suites: a sofa with timber arms, a low table,
  a screen, a double bed made up under a reading light behind a timber screen, and a glazed shower
  with a brass rose.

## Walking the aisle

`cabinWalk.ts` is the pure half: `aislesOf` reads the aisles off the widest class's layout, so a
narrow body has one and a wide body two; `standableInCabin` lets you stand in an aisle or in either
galley, which are open across the tube, and nowhere else; `walkCabin` slides you along a row rather
than stopping dead against it; `seatBeside` says which free seat you are standing next to; and
`cabinChase` is the camera, behind the shoulder and pulled in at the ends.

`CabinWalker.tsx` drives it with the concourse's controls — W A S D or the arrows, drag to turn,
space or enter to sit — and the panel shows the seat you are beside with a "Sit in 14A" button.
While you walk, the roof goes solid, the class dividers are taken out of the way, and `Look` keeps
its hands off the camera.

The traveller figure now lives in `traveller.tsx`, so the same person walks the concourse and the
aisle.

## Real flights

`npm run sync:flights` fetches real flights on the terminal's 24 busiest Indian routes, both
ways, and writes it to `src/data/air/generated/schedules.json`. That file is git-ignored: schedules
and fares go stale within days, and they are not ours to redistribute. Without it the terminal
invents flights exactly as before, and the ticket desk says so.

- **No key at all** is the default, and it still gets real flights. `api.adsb.lol` says which
  airliners are in the sky over Delhi, Mumbai, Bengaluru, Kolkata, Hyderabad and Kochi this
  minute; `api.adsbdb.com` says what route each callsign flies. Neither needs a sign-up, so the
  carriers, flight numbers and city pairs on the board are those really flying today. Neither
  knows a timetable, so each flight takes a fixed slot through the day from its own number and its
  time in the air is reckoned from the distance between the two airports.
- **`--source opensky`** is free too and has real times with it: the OpenSky Network records what
  every transponder reported, so a flight's own departure and arrival come back. Anonymously it
  serves only the last few hours and a small allowance of calls a day, and answers `429` once that
  allowance is spent — so it is the richer source when it answers and the script says plainly when
  it does not.
- **Amadeus** is used when it has a key — its self-service test environment is free and its Flight
  Offers Search gives times, aircraft types and fares together. Put `AMADEUS_KEY` and
  `AMADEUS_SECRET` in `.env` from developers.amadeus.com.
- **aviationstack** is the alternative with `AVIATIONSTACK_KEY`: times but no fares, so fares are
  charged by the kilometre as the invented flights are.

`data/live.ts` maps a stored schedule onto the same `Flight` the rest of the terminal already
takes, so nothing downstream knows which it has: real carriers keep their liveries (IndiGo, Air
India, Vistara, SpiceJet, Akasa, Air India Express, Go First) and an unknown one borrows a house
livery; the IATA type code decides narrow or wide body; and gate, stand and seats left are hashed
from the flight's id, so a flight always parks in the same place.

## On a slow machine

`world/budget.ts` holds what each kind of device can afford, and `AirWorlds` hands it down to every
part of the airport. A desktop gets all of it. A tablet halves the textures, thins the crowd, parks
four aircraft instead of six, hangs three chandeliers instead of five and leaves the floor matt. A
phone goes further still: quarter-size textures, no shadow map, no reflected environment, one deck
of cloud, and the city is unmounted while the airport is open so the two are never on the graphics
card at once. The visitor's own aircraft is always built, whatever the budget.

The city's own `Merged` now does the airport's heavy lifting too: the pier, the apron and its
markings, the planters and the chandeliers are each drawn as one mesh a material instead of
hundreds of small ones. Each merge carries a `key` of whatever would change it — the flight, the
budget — so a new livery or a thriftier device still remounts and rebuilds it. That, with the work
below, took the settled concourse from about 1,490 objects drawn a frame to 564.

Three more things keep the tab answering. The world is built in waves, a frame apart — the hall
and the visitor first, then the counters, then the apron, then the furnishing — so no single frame
has to build everything and the browser never offers to kill the page. Only the visitor's own
aircraft is built in full: the others parked along the pier are `far`, a shape with wings and
engines and no windows, doors, gear or lights, which took that row of the scene from 578 meshes to
40. And `QualityGuard` now feeds the measured frame rate back into the budget, so a desktop that
cannot keep up is treated as a tablet, and one that still cannot as a phone.

Turning on the simple view now also turns the airport's canvas off, as it already did for the city
and the cinema: the journey still works, counter by counter, with no 3D at all.

## Finding your way

A first visitor does not know they are standing in a terminal they can walk, and should not have
to find a lit map on a counter to say where they are flying. So:

- A welcome card, shown once and remembered in `localStorage`, says what the place is, that you
  can walk it, and that you never have to.
- Every counter's panel carries one line of what it wants from you, in `WHAT_TO_DO`.
- The ticket desk has the whole choice in words: two city pickers and the day's departures with
  time, carrier, flight number and fare. The lit map and the slips on the counter still work and
  set the same state — they are the scenic way to do it, not the only way.

Other travellers now walk lanes that run clear from end to end. `clearLane` in `terminal.ts` takes
the lane a walker was given and moves it aside until nothing on the way is in it, over the stretch
the crowd actually walks — short of the gate, which sits across the middle of the hall. Nobody
strolls through a planter any more.

## Why it froze, and the rule that keeps it from freezing

The freeze was never the number of objects. three.js writes the number of lights into every
shader it compiles, and unrolls the loop over them, so every material's shader held the lighting
code once per light — and the terminal had about fifty-two: one under every pin on the lit map,
eight in the roof, one per counter, five chandeliers, four apron floodlights, the aircraft's nav
lights, beacon and strobes, and the bus. On Windows, Chrome translates each shader for Direct3D,
and a shader that size takes seconds to compile; there were ninety-two of them. Worse, the count
kept changing — the strobes switched two lights on and off by visibility, each loading wave
brought new lights, and the bus arrived with three when you paid — and every change compiled
every shader again.

So, the rule: **the airport has three real lights in the hall and three in the cabin, mounted
with the world and never added, removed or hidden.** Everything else that shines — rooflights,
chandeliers, map pins, signs, the aircraft's bulbs, the bus — is a glowing surface, which costs
nothing. `lightcheck.mjs` counts them in the source and fails if one creeps back.

And every world is shown through `Reveal` in `parts.tsx`: it builds the world, compiles its shaders
with `compileAsync` — on the browser's own threads, where the browser can — and draws no frame at
all until they are ready, so the first frame drawn is one that will not stall. Measured with the
same software renderer: shader programs 92 → 52, the worst single freeze 117.8 s → 11.7 s, and the
rest of that is this test machine drawing frames without a graphics card.
