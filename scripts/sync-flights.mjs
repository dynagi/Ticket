// Fetches real schedules and fares for the terminal's routes, so the departures board shows flights
// that exist rather than invented ones.
//   npm run sync:flights                 the busiest routes
//   npm run sync:flights -- DEL BOM BLR  only routes between these airports
//   npm run sync:flights -- --on 2026-12-24
//
// Amadeus is asked first: its self-service test environment is free, and its Flight Offers Search
// gives times, aircraft types and prices together. Put these two lines in .env.local, from
// https://developers.amadeus.com (Self-Service → My apps):
//   AMADEUS_KEY=...
//   AMADEUS_SECRET=...
// With AVIATIONSTACK_KEY instead, timetables are read from aviationstack, which has no fares, so
// fares are charged by the kilometre as the invented flights are.
//
// The result goes to src/data/air/generated/schedules.json, which is git-ignored: schedules go
// stale within days and are not ours to redistribute. Without the file, the site invents flights.

import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const OUT = path.join(ROOT, 'src/data/air/generated/schedules.json')
const env = path.join(ROOT, '.env.local')
if (existsSync(env)) process.loadEnvFile(env)

const args = process.argv.slice(2)
const onAt = args.indexOf('--on')
const only = args.filter((a) => !a.startsWith('--') && a.length === 3).map((a) => a.toUpperCase())
/** Schedules are read for a day far enough ahead that every flight is still sellable. */
const on = onAt >= 0 ? args[onAt + 1] : new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10)

/** The routes worth having: the busiest Indian city pairs, both ways. */
const ROUTES = [
  ['DEL', 'BOM'], ['DEL', 'BLR'], ['DEL', 'CCU'], ['DEL', 'MAA'], ['DEL', 'HYD'], ['DEL', 'GOI'],
  ['BOM', 'BLR'], ['BOM', 'CCU'], ['BOM', 'MAA'], ['BOM', 'HYD'], ['BOM', 'GOI'], ['BOM', 'AMD'],
  ['BLR', 'MAA'], ['BLR', 'HYD'], ['BLR', 'CCU'], ['BLR', 'COK'], ['MAA', 'HYD'], ['CCU', 'HYD'],
  ['DEL', 'JAI'], ['DEL', 'IXC'], ['DEL', 'SXR'], ['DEL', 'PNQ'], ['BOM', 'JAI'], ['BLR', 'PNQ'],
]

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const minutes = (iso) => {
  const t = iso.slice(11, 16).split(':')
  return Number(t[0]) * 60 + Number(t[1])
}
/** PT2H15M → 135 */
const span = (d) => {
  const h = /(\d+)H/.exec(d ?? '')?.[1] ?? 0
  const m = /(\d+)M/.exec(d ?? '')?.[1] ?? 0
  return Number(h) * 60 + Number(m)
}

async function amadeusToken(key, secret) {
  const res = await fetch('https://test.api.amadeus.com/v1/security/oauth2/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: key, client_secret: secret }),
  })
  if (!res.ok) throw new Error(`token: ${res.status} ${(await res.text()).slice(0, 200)}`)
  return (await res.json()).access_token
}

/** Non-stop offers on one route, as schedules. */
async function amadeusRoute(token, from, to, day) {
  const url = new URL('https://test.api.amadeus.com/v2/shopping/flight-offers')
  url.search = new URLSearchParams({
    originLocationCode: from,
    destinationLocationCode: to,
    departureDate: day,
    adults: '1',
    nonStop: 'true',
    currencyCode: 'INR',
    max: '12',
  }).toString()
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } })
  if (res.status === 429) return 'busy'
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 220)}`)
  const json = await res.json()
  const names = json.dictionaries?.carriers ?? {}
  const out = []
  for (const offer of json.data ?? []) {
    const leg = offer.itineraries?.[0]?.segments?.[0]
    if (!leg) continue
    const fare = Math.round(Number(offer.price?.grandTotal ?? offer.price?.total ?? 0))
    out.push({
      carrier: leg.carrierCode,
      carrierName: names[leg.carrierCode],
      number: String(leg.number),
      departs: minutes(leg.departure.at),
      arrives: minutes(leg.arrival.at),
      minutes: span(leg.duration) || span(offer.itineraries[0].duration),
      aircraft: leg.aircraft?.code,
      ...(fare > 0 ? { fare } : {}),
    })
  }
  return out
}

/** aviationstack's timetable: times but no fares. */
async function stackRoute(key, from, to) {
  const url = new URL('https://api.aviationstack.com/v1/flights')
  url.search = new URLSearchParams({ access_key: key, dep_iata: from, arr_iata: to, limit: '20' }).toString()
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`)
  const json = await res.json()
  if (json.error) throw new Error(json.error.message ?? JSON.stringify(json.error).slice(0, 200))
  const seen = new Set()
  const out = []
  for (const f of json.data ?? []) {
    const number = f.flight?.number
    const carrier = f.airline?.iata
    if (!number || !carrier || seen.has(`${carrier}${number}`)) continue
    seen.add(`${carrier}${number}`)
    const departs = minutes(f.departure?.scheduled ?? '')
    const arrives = minutes(f.arrival?.scheduled ?? '')
    if (!Number.isFinite(departs) || !Number.isFinite(arrives)) continue
    out.push({
      carrier,
      carrierName: f.airline?.name,
      number: String(number),
      departs,
      arrives,
      minutes: (arrives - departs + 1440) % 1440,
      aircraft: f.aircraft?.iata ?? undefined,
    })
  }
  return out
}

async function main() {
  const key = process.env.AMADEUS_KEY?.trim()
  const secret = process.env.AMADEUS_SECRET?.trim()
  const stack = process.env.AVIATIONSTACK_KEY?.trim()
  const routes = ROUTES.filter(([a, b]) => !only.length || (only.includes(a) && only.includes(b)))
  if (!routes.length) return console.log('No route in the list uses only', only.join(', '))

  if (!key && !stack) {
    console.error('No flight data key in .env.local, so nothing can be fetched.')
    console.error('Either:  AMADEUS_KEY=... and AMADEUS_SECRET=...   (free, with fares — developers.amadeus.com)')
    console.error('    or:  AVIATIONSTACK_KEY=...                    (free, times only — aviationstack.com)')
    console.error(`\nThe terminal still works: all ${routes.length} routes fall back to flights it makes up itself.`)
    process.exitCode = 1
    return
  }

  const source = key ? 'amadeus' : 'aviationstack'
  console.log(`Reading ${routes.length} routes from ${source}, for ${on}.`)
  const token = key ? await amadeusToken(key, secret) : null

  // Keep whatever was fetched before, so one bad run does not empty the board.
  let before = { routes: {} }
  if (existsSync(OUT)) before = JSON.parse(await readFile(OUT, 'utf8'))
  const out = { fetched: new Date().toISOString(), source, on, routes: { ...before.routes } }

  let got = 0
  for (const [a, b] of routes) {
    for (const [from, to] of [[a, b], [b, a]]) {
      process.stdout.write(`· ${from}–${to} `)
      try {
        let rows = token ? await amadeusRoute(token, from, to, on) : await stackRoute(stack, from, to)
        if (rows === 'busy') {
          console.log('rate limited; waiting 20s')
          await wait(20000)
          rows = token ? await amadeusRoute(token, from, to, on) : []
        }
        if (Array.isArray(rows) && rows.length) {
          out.routes[`${from}-${to}`] = rows.sort((x, y) => x.departs - y.departs)
          got++
          console.log(`${rows.length} flights`)
        } else {
          console.log('none offered')
        }
      } catch (err) {
        console.log(`failed: ${err.message}`)
      }
      await wait(700)
    }
  }

  if (!got) {
    console.error('\nNothing came back, so the file is left as it was.')
    process.exitCode = 1
    return
  }
  await mkdir(path.dirname(OUT), { recursive: true })
  await writeFile(OUT, `${JSON.stringify(out, null, 1)}\n`)
  const flights = Object.values(out.routes).reduce((n, r) => n + r.length, 0)
  console.log(`\n${got} routes, ${flights} flights → src/data/air/generated/schedules.json`)
  console.log('Reload the site: the ticket desk and the board now show real flights.')
}

await main()
