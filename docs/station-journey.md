# The station journey

Booking a train by walking through Mumbai's Chhatrapati Shivaji Maharaj Terminus (CSMT), the old
Victoria Terminus. It is built the same way as the airport (see `airport-journey.md`): there is no
form to fill in, every step is a place in a 3D station, and the thing you touch there is the control.
Every choice made in the scene can also be made from the panel, so nobody has to walk.

Open it from the city: walk up to **Rajpath Rail Booking** and press **Walk into CSMT station**, or
go straight to `/trains`.

## The route through the station

| # | Place | What the visitor does | Store it writes |
|---|-------|----------------------|-----------------|
| 1 | **Forecourt** | Stands in front of the façade (dome, clock gable, lion and tiger on the gate piers) and picks a day to travel | `day` |
| 2 | **Star Chamber** | At the reservation windows, under the star-vaulted ceiling, picks a destination on the wall map (or the list), a train and a class | `to`, `train`, `klass` |
| 3 | **Chai stall** | Takes things off the counter for the journey: cutting chai, vada pav, a packed thali. Optional | `snacks` |
| 4 | **Payment window** | Scans the UPI code or taps a card; the receipt feeds out | `paid` |
| 5 | **Departure board** | Finds the train on the board in the concourse; its row is lit, with its platform | |
| 6 | **Platform** | Walks the island to the coach. The coach position boards show every coach; yours is lit and its door outlined | `coach` |
| 7 | **On board** | Sees the coach from above with its roof off, picks a berth (or a seat), sits in it, books it. The train pulls out | `berth`, `booked` |

Each step opens once the ones before it are settled, and earlier ones stay open so a choice can be
changed. Changing the day, the destination, the train or the class throws away the payment and the
berth built on it (`choose` in `journey.ts`).

## The trains

Every journey starts at CSMT. The trains are real ones that start there, with their real numbers
and timetabled departure times: the Rajdhani to Delhi, the Deccan Queen to Pune, the Gitanjali and
the Howrah Mail to Kolkata, the Punjab Mail, the Vande Bharat and the Konkan Kanya to Goa, and more.
The times are not kept up to date. Fares, platforms, coach order, how full each class is and which
berths are taken are all worked out in `data/trains.ts` and `data/coach.ts`, from the train number
and the date, so they come out the same every time. Nothing is booked.

Classes and how their coaches are laid out, in metres, as an LHB coach is:

| Class | Coach letter | Layout | Berths or seats |
|---|---|---|---|
| AC First (1A) | H | 2 coupés and 4 cabins off a corridor | 20 |
| AC 2 Tier (2A) | A | 9 bays: lower and upper each side, side lower and side upper | 54 |
| AC 3 Tier (3A) | B | 9 bays: lower, middle, upper each side, two side berths | 72 |
| Sleeper (SL) | S | as 3A, with fans | 72 |
| AC Chair Car (CC) | C | 3 + 2 rows | 80 |
| Executive Chair (EC) | E | 2 + 2 rows | 56 |

Berths are numbered the Indian Railways way: in a 3A bay, 1 lower, 2 middle, 3 upper, 4 lower,
5 middle, 6 upper, 7 side lower, 8 side upper.

## Pieces

```
src/rail/
  data/stations.ts     CSMT and the far ends of its trains: codes, names, real coordinates
  data/trains.ts       the services, the classes, fares, the rake (coach order) of each train
  data/coach.ts        PURE: every berth in a coach, in metres; which are taken; the best free one
  journey.ts           PURE: the steps, what each needs, the bill, what a change undoes
  journey.test.ts      trains, coaches, berth numbering, the bill, the step machine
  store.ts             the journey store (useSyncExternalStore, like the airport's)
  TrainsApp.tsx        the /trains page: the step row, the panel, the ticket, the thumb pad
  world/
    RailWorlds.tsx     which world is showing: the station, or the coach
    StationWorld.tsx   the station as one world, built a wave a frame; its lights and crowd
    station.ts         PURE: the plan of the station, collisions, where each place is, routes
    station.test.ts    every guided route, for every train and class, stays on walkable floor
    Facade.tsx         the forecourt, the façade, the dome, the clock, the lion and the tiger
    Chamber.tsx        the Star Chamber: tiles, granite columns, stained glass, the star vault
    Counters.tsx       the reservation windows and their route map, the chai stall, payment
    Concourse.tsx      the concourse, its departure board and its clock
    Platforms.tsx      the islands, the tracks, the sheds, the coach position boards, the trains
    TrainModel.tsx     a train: WAP-7 locomotive, LHB coaches in its livery, Vande Bharat noses
    CoachWorld.tsx     inside a coach: berths, fittings, the view out, the train pulling out
    coachView.ts       PURE: the camera from above, and at a berth
    Walker.tsx         walking the station, and the guided walk between places
    kit.tsx            the curtain, the chase camera, how it frames each place, the evening sky
    mats.ts            sandstone, basalt, Minton tiles, the star vault, stained glass, concrete
```

What it borrows from the airport, without changing it: the traveller figure (`traveller.tsx`),
`B`, `C`, `Words` and `span` from `parts.tsx`, the materials in `mats.ts` that both share (brass,
glass, steel, skin), the device budget, the wave loader, the lens fit and the environment map from
`sky.tsx`. Its own `Reveal` and chase camera are small copies that report to the station's store
and know the station's walls.

## How it moves

- **Walking** is third person, over the traveller's shoulder, with the airport's controls: W A S D or
  the arrows, Q / E or a drag to turn, Shift to run, and the thumb pad on a touchscreen.
- **The forecourt** is seen from well back in the street, so the whole façade and its dome are in
  the picture. Through the door the camera closes in.
- **At each place** the camera steps back and slides a little to the side to take the whole of it
  in, and to keep it clear of the panel: the route map over the windows, the board hung high over
  the concourse (`AT_PLACE` in `kit.tsx`).
- **The guided walk** goes through doors rather than walls, round the chai stall, and up the island
  beside the track. Platforms are long, so the walk speeds up to cover any distance in about six
  seconds. Reduced motion jumps instead.
- **Aboard**, the coach is first seen from above, side-on from the platform, with its roof lifted off.
  Tapping a berth takes the camera down beside it, looking at it and out of its window. A middle or
  upper berth looks at the ceiling, which is the point. Booking it starts the train: the platform
  slides past the window, slowly at first, and then the line runs out between fields under the
  overhead-line masts.

## Checking it

```bash
npm test                      # includes src/rail/journey.test.ts and src/rail/world/station.test.ts
```

In development the journey can be driven from the browser console, to look at a late step without
walking the whole station:

```js
takeTrain(trainBy('22221', rail.get().day), '3A')   // the Rajdhani, AC 3 tier
rail.set({ paid: true, walkingTo: 'platform' })      // walk out to the coach
rail.set({ coach: 'B1', step: 'coach' })             // or go straight aboard
```
