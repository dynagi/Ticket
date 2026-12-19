# Aura

A 3D ticketing website: you walk a small city, step into a shop, and book. The cinema books a seat
in a theatre; the airport (`/flights`) walks you through a terminal to your seat on the aircraft; the
station (`/trains`) walks you through Mumbai CSMT to your berth on the train. Built with React 19,
React Router, Vite 8, Tailwind 4, and three.js (`@react-three/fiber` + `drei`).

How the airport and the station work, and which file does what: [docs/airport-journey.md](docs/airport-journey.md)
and [docs/station-journey.md](docs/station-journey.md).

## Requirements

- **Node.js 22 or newer** (`process.loadEnvFile` is used by the sync scripts). Check with `node -v`.
- npm 10 or newer.
- A browser with WebGL2 — current Chrome, Edge, Firefox or Safari. A discrete or recent integrated
  GPU makes the city much smoother.

## Run it

```bash
npm install
npm run dev
```

Then open **http://localhost:5173/**. The first load spends a few seconds on the loading screen
while Vite pre-bundles three.js and the 3D chunk compiles; later loads are fast.

To stop the server, press `Ctrl+C` in its terminal.

### Production build

```bash
npm run build     # type-checks with tsc, then builds into dist/
npm run preview   # serves dist/ at http://localhost:4173/
```

### Other hosts on your network

```bash
npm run dev -- --host
```

Vite then prints a `Network:` address you can open from a phone on the same Wi-Fi.

## Real theatres, and the walkable theatre district

Pick a film, then its theatres, and the step is backed by a small city you can walk: every cinema
is a building standing where it really stands. Real latitudes and longitudes are projected to
metres and scaled down until the furthest cinema is a short walk from the plaza, so bearings and
relative distances stay true — a cinema east of the city centre stands east of the plaza here too.
Streets, blocks, trees and lamp posts are generated around them from the city's id, so a city
looks the same on every visit.

Press **Walk the district** on the theatres step (or **See the district from above** to go back):

| Control | What it does |
| --- | --- |
| `W` `A` `S` `D` or arrow keys | Walk |
| Drag the scene, or `Q` / `E` | Look round |
| `Shift` | Run |
| Click a cinema | Choose it and see its showtimes |
| Walk to the doors, then `Enter` | The same, on foot |
| Minimap pins (bottom right) | Click to choose a cinema |
| The round pad (touch screens) | Walk and turn with one thumb |

### Going inside

Click a cinema while walking, or walk to its doors and press `Enter`:

1. **The doors swing open** — they stand ajar as you approach, and open fully as you go in.
2. **The camera walks you through** the doorway, about two seconds.
3. **You arrive in the foyer**: carpet, the ticket and snack counters, poster cases down both
   walls, and the film's **trailer playing on the screen over the doors to the hall**. Walk here
   with the same keys; walk back out through the street doors, or press **Back out to the street**.
4. **Pick a showtime** and you go into the auditorium itself.

### The auditorium, and choosing a seat

The hall is a real room: the screen at the far end with the trailer on it, curtains either side,
and fourteen rows climbing away from it so each row looks over the one in front.

| Control | What it does |
| --- | --- |
| Click a seat | Choose it (up to 10). Taken seats are dark and can't be clicked |
| **Sit in my seat** | The camera drops into that seat so you see the screen from there |
| **Best seats for us** | Finds the free run with the best view of the screen, not just the middle |
| **Choose from a list instead** | The same seats as a plain grid, for keyboards and screen readers |

Seat classes (Classic at the front, Prime in the middle, Recliner at the back, with couple seats
on the last row) carry their own prices on top of the show's. Which seats are already gone is
worked out from the show's own id, so a link to a show always finds the same hall — busier shows
are fuller, and a hall fills from the middle outwards, as real ones do.

Seat prices, availability and the booking itself are demo data: no money changes hands.

### Where the cinemas come from

```bash
npm run sync:theatres            # every supported city
npm run sync:theatres mumbai pune   # just these
npm run sync:theatres -- --osm   # ignore the Google key and ask OpenStreetMap
```

- **With `GOOGLE_MAPS_API_KEY` in `.env`** the script asks the **Google Places API (New)**:
  real names, addresses, coordinates, ratings and review counts. The key needs billing and the
  Places API (New) enabled. Get one at https://console.cloud.google.com/google/maps-apis.
- **Without a key** it asks **OpenStreetMap's Overpass API** — free and no key, but no ratings, and
  coverage in smaller cities is patchier. Overpass is a shared public server: if it answers "busy",
  wait a few minutes and run it again.
- **Without either**, the site falls back to invented theatres in real cities, so it always works.

Showtimes, prices, seat maps, halls and facilities are demo data in every case — no public API
gives those. The note under the theatre list says which source the places came from.

The output, `src/data/cinema/generated/theatres.json`, is git-ignored: Google's terms only allow
place data to be cached briefly, so re-run the script when it goes stale. Restart the dev server
after the first run.

## Optional: real film data

Films, posters and cast photos. The site runs without any API key — it falls back to the films bundled in `src/data/cinema/`. To
show what is actually in cinemas in India, with real posters, cast photos and trailers:

1. Get a TMDB **API Read Access Token** from https://www.themoviedb.org/settings/api.
2. Create `.env` in the project root:

   ```
   TMDB_TOKEN=your_token_here
   ```

3. Run:

   ```bash
   npm run sync:tmdb      # films, posters and cast photos, plus trailers
   npm run sync:trailers  # trailers only, if you just want to refresh those
   ```

The token is only read by the scripts in `scripts/`, so it never reaches the browser. The output
(`src/data/cinema/generated/`, `public/cinema/tmdb/`) is git-ignored. Restart `npm run dev` after
the first sync so Vite picks up the new files.

## Optional: local media

These folders are git-ignored because of file size and rights, and the app works without them —
anything missing is simply left out.

- `src/data/cinema/generated/theatres.json` — real cinema locations (see above).
- `public/assets/movies/previews/` — preview clips (`.mp4` / `.webm`) played on the cinema screen.
- `public/assets/movies/posters/` — poster images.
- `public/assets/intro/movies/sticker-1.png` … `sticker-6.png` — the collage on the screen in the
  welcome film. With none present, a sunset shows instead. See
  [src/config/introScreens.ts](src/config/introScreens.ts) to change the layout.

Adding or removing a file under `public/assets/movies/` reloads the page automatically while the dev
server is running.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload on port 5173 |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the built `dist/` locally |
| `npm run sync:tmdb` | Download films, images and trailers from TMDB (needs `TMDB_TOKEN`) |
| `npm run sync:trailers` | Refresh only the trailer map |
| `npm run sync:theatres` | Download the real cinemas of every city (Google Places, or OpenStreetMap without a key) |

## Layout

```
src/
  app/          routes and page shells
  cinema/       the cinema interior, screen and seating
  cinema/world/TheatreCityWorld.tsx   the district you walk; walker.ts holds where you are
  cinema/world/FoyerWorld.tsx         the entrance hall you step into
  cinema/world/AuditoriumWorld.tsx    the hall itself; auditorium.ts is its shape, booking.ts your seats
  data/cinema/seats.ts                the seat plan, classes and prices of one show
  city/         street plan and the buildings generated from it
  scene/        shared three.js scene, lighting and postprocessing
  intro/        the welcome film
  city/theatreCity.ts  the walkable theatre district, laid out from real cinema coordinates
  navigation/   movement and wayfinding
  components/   2D interface
  config/       things meant to be edited (e.g. introScreens.ts)
  data/         film data, plus generated/ when synced
  store/, hooks/
public/         static files: textures, cinema assets, movie media
scripts/        TMDB/YouTube sync and the movie-files Vite plugin
```

## Troubleshooting

**`Cannot find native binding` (rolldown), or `Cannot find package 'tinyglobby'`** — an interrupted
`npm install` leaves truncated files behind. Fix it with a clean reinstall:

```bash
rm -rf node_modules
npm install
```

**`npm run sync:theatres` says a server is busy or answered 502** — Overpass is a free shared
server and goes over capacity for minutes at a time. Run it again later, or add a Google key. The
previous download, or the invented theatres, keep working meanwhile.

**Port 5173 already in use** — Vite moves to the next free port and prints it; or set one with
`npm run dev -- --port 5180`.

**The city is slow or the page is a black screen** — check that hardware acceleration is on in your
browser and that WebGL2 works (https://get.webgl.org/webgl2).
