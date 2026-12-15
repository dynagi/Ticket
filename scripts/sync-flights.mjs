// Fetches real flights for the terminal's routes, so the departures board shows flights that
// exist rather than invented ones.
//   npm run sync:flights                 free and keyless: real airliners flying right now
//   npm run sync:flights -- DEL BOM BLR  only routes between these airports
//   npm run sync:flights -- --source opensky  free too: real departures of the last few hours
//   npm run sync:flights -- --on 2026-12-24   (with an Amadeus key: schedules for a future day)
//
// With no key at all it listens to two open databases that ask for no sign-up: api.adsb.lol says
// which airliners are in the sky over the hubs this minute, and api.adsbdb.com says what route
// each callsign flies. So the carriers, flight numbers and city pairs on the board are real and
// flying today. Neither says when a flight is timetabled, so each one is given a fixed slot
// through the flying day from its own number, and its time in the air is reckoned from the
// distance; fares are charged by the kilometre as the invented flights are.
//
// --source opensky reads the OpenSky Network instead, which records what every transponder
// reported, so the times are real too. Without a login it serves only the last few hours and a
// small allowance of calls a day, and answers 429 once that is spent.
//
// Amadeus is used when it has a key: its self-service test environment is free, and its Flight
// Offers Search gives times, aircraft types and prices together. Put these two lines in
// .env.local, from https://developers.amadeus.com (Self-Service -> My apps):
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
const sourceAt = args.indexOf('--source')
const wanted = sourceAt >= 0 ? args[sourceAt + 1] : null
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
/** Outbound requests say what they are, and nothing about whose machine they come from. */
const AGENT = { 'user-agent': 'aura-terminal/0.1 (departures board)' }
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

/** The ICAO codes of the airports the terminal knows, read straight from the app's own list. */
async function icaoMap() {
  const src = await readFile(path.join(ROOT, 'src/air/data/airports.ts'), 'utf8')
  const out = new Map()
  for (const m of src.matchAll(/code: '([A-Z]{3})', icao: '([A-Z]{4})'/g)) out.set(m[2], m[1])
  return out
}

/**
 * Airline callsign prefixes. A transponder says IGO2134, not 6E 2134, so the three-letter ICAO
 * prefix is turned back into the two-letter code the board prints.
 */
const CALLSIGNS = {
  IGO: '6E', AIC: 'AI', VTI: 'UK', SEJ: 'SG', AKJ: 'QP', AXB: 'IX', GOW: 'G8', LLR: 'QP',
  UAE: 'EK', QTR: 'QR', SIA: 'SQ', THA: 'TG', ETD: 'EY', BAW: 'BA', DLH: 'LH', AFR: 'AF',
  SVA: 'SV', MSR: 'MS', OMA: 'WY', GFA: 'GF', KAL: 'KE', ANA: 'NH', CPA: 'CX', MAS: 'MH',
}

/** Where to listen for aircraft: the hubs, each sweep reaching a few hundred miles around. */
const LISTEN = [
  { at: [28.56, 77.1], name: 'Delhi' },
  { at: [19.09, 72.87], name: 'Mumbai' },
  { at: [13.2, 77.71], name: 'Bengaluru' },
  { at: [22.65, 88.45], name: 'Kolkata' },
  { at: [17.24, 78.43], name: 'Hyderabad' },
  { at: [10.15, 76.39], name: 'Kochi' },
]

/** Kilometres between two points on the globe. */
function apart([la1, lo1], [la2, lo2]) {
  const rad = Math.PI / 180
  const dLa = (la2 - la1) * rad
  const dLo = (lo2 - lo1) * rad
  const a =
    Math.sin(dLa / 2) ** 2 + Math.cos(la1 * rad) * Math.cos(la2 * rad) * Math.sin(dLo / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(a))
}

/**
 * A departure time for a flight whose number is real but whose timetable we have not been told:
 * the number itself picks a slot through the flying day, so the same flight always leaves at the
 * same time and a route's flights spread out rather than piling up.
 */
function slotOf(carrier, number) {
  let h = 7
  for (const ch of `${carrier}${number}`) h = (h * 31 + ch.charCodeAt(0)) % 100000
  return 6 * 60 + (h % 60) * 15 // 06:00 to 20:45, on the quarter hour
}

/** Every airliner in the sky over the hubs, by callsign. Free, no sign-up. */
async function aloft() {
  const seen = new Set()
  for (const spot of LISTEN) {
    const url = `https://api.adsb.lol/v2/point/${spot.at[0]}/${spot.at[1]}/250`
    const res = await fetch(url, { headers: AGENT })
    if (!res.ok) {
      console.log(`  ${spot.name}: ${res.status}`)
      continue
    }
    const json = await res.json()
    let found = 0
    for (const plane of json.ac ?? []) {
      const callsign = (plane.flight ?? '').trim().toUpperCase()
      if (!CALLSIGNS[callsign.slice(0, 3)]) continue
      if (!seen.has(callsign)) found++
      seen.add(callsign)
    }
    console.log(`  ${spot.name}: ${found} new`)
    await wait(600)
  }
  return [...seen]
}

/** 6E277 with the code 6E is flight 277; anything that does not start with the code is no use. */
function numberIn(callsign, code) {
  if (!callsign || !code || !callsign.startsWith(code)) return null
  // A transponder adds a letter or two of its own on repositioning legs; the board wants the
  // flight number the airline prints.
  const rest = callsign.slice(code.length).replace(/^0+/, '').replace(/[A-Z]+$/, '')
  return /^\d+$/.test(rest) ? rest : null
}

/** What route a callsign flies, from the open callsign database. Free, no sign-up. */
async function routeOf(callsign) {
  const res = await fetch(`https://api.adsbdb.com/v0/callsign/${callsign}`, { headers: AGENT })
  if (res.status === 404) return null
  if (res.status === 429) return 'busy'
  if (!res.ok) throw new Error(`${res.status}`)
  const leg = (await res.json()).response?.flightroute
  if (!leg?.origin?.iata_code || !leg?.destination?.iata_code) return null
  return {
    from: leg.origin.iata_code,
    to: leg.destination.iata_code,
    carrier: leg.airline?.iata ?? CALLSIGNS[callsign.slice(0, 3)],
    carrierName: leg.airline?.name,
    number: numberIn(leg.callsign_iata, leg.airline?.iata) ?? numberIn(callsign, callsign.slice(0, 3)) ?? callsign,
    km: apart(
      [leg.origin.latitude, leg.origin.longitude],
      [leg.destination.latitude, leg.destination.longitude],
    ),
  }
}

/** One airport's departures over a window, as schedules by route. */
async function openskyAirport(icao, begin, end, known) {
  const url = `https://opensky-network.org/api/flights/departure?airport=${icao}&begin=${begin}&end=${end}`
  const res = await fetch(url, { headers: AGENT })
  if (res.status === 404) return {}
  if (res.status === 429) return 'busy'
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 160)}`)
  const rows = await res.json()
  const from = known.get(icao)
  const byRoute = {}
  const seen = new Set()
  for (const r of rows) {
    const to = known.get(r.estArrivalAirport ?? '')
    if (!to || to === from) continue
    const callsign = (r.callsign ?? '').trim()
    const prefix = callsign.slice(0, 3).toUpperCase()
    const carrier = CALLSIGNS[prefix]
    if (!carrier) continue
    const number = callsign.slice(3).replace(/^0+/, '') || callsign
    const key = `${from}-${to}`
    if (seen.has(`${key}${carrier}${number}`)) continue
    seen.add(`${key}${carrier}${number}`)
    // Transponder times are UTC; the board is local, and every airport here keeps IST.
    const local = (unix) => Math.round(((unix + 5.5 * 3600) % 86400) / 60)
    const departs = local(r.firstSeen)
    const arrives = local(r.lastSeen)
    const flown = Math.round((r.lastSeen - r.firstSeen) / 60)
    if (!Number.isFinite(departs) || flown < 25 || flown > 600) continue
    ;(byRoute[key] ??= []).push({ carrier, carrierName: undefined, number, departs, arrives, minutes: flown })
  }
  return byRoute
}

async function main(force) {
  const key = process.env.AMADEUS_KEY?.trim()
  const secret = process.env.AMADEUS_SECRET?.trim()
  const stack = process.env.AVIATIONSTACK_KEY?.trim()
  const routes = ROUTES.filter(([a, b]) => !only.length || (only.includes(a) && only.includes(b)))
  if (!routes.length) return console.log('No route in the list uses only', only.join(', '))


  const source = force ?? wanted ?? (key ? 'amadeus' : stack ? 'aviationstack' : 'adsb')
  const token = source === 'amadeus' ? await amadeusToken(key, secret) : null

  // Keep whatever was fetched before, so one bad run does not empty the board.
  let before = { routes: {} }
  if (existsSync(OUT)) before = JSON.parse(await readFile(OUT, 'utf8'))
  const out = { fetched: new Date().toISOString(), source, on, routes: { ...before.routes } }
  let got = 0

  if (source === 'adsb') {
    const mine = new Set(routes.flat())
    // These are the flights flying today, whatever day was asked for.
    out.on = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10)
    console.log('Listening for real airliners over India. No key needed.')
    const callsigns = await aloft()
    console.log(`${callsigns.length} airliners aloft; looking up what each one flies.`)
    let limited = false
    for (const callsign of callsigns) {
      try {
        let leg = await routeOf(callsign)
        if (leg === 'busy') {
          await wait(10000)
          leg = await routeOf(callsign)
        }
        if (leg === 'busy') {
          limited = true
          break
        }
        if (!leg || leg.from === leg.to) continue
        if (!mine.has(leg.from) || !mine.has(leg.to)) continue
        const key = `${leg.from}-${leg.to}`
        const have = (out.routes[key] ??= [])
        if (have.some((h) => h.carrier === leg.carrier && h.number === leg.number)) continue
        const departs = slotOf(leg.carrier, leg.number)
        const flown = Math.round(35 + leg.km / 12) // climb and descent, then about 720 km/h
        have.push({
          carrier: leg.carrier,
          carrierName: leg.carrierName,
          number: leg.number,
          departs,
          arrives: (departs + flown) % 1440,
          minutes: flown,
        })
        console.log(`· ${leg.carrier} ${leg.number}  ${key}`)
      } catch {
        // One unreadable callsign is no reason to lose the rest.
      }
      await wait(450)
    }
    for (const key of Object.keys(out.routes)) {
      out.routes[key].sort((x, y) => x.departs - y.departs)
      got++
    }
    if (limited) console.log('The callsign database asked us to slow down, so this is what we have.')
  } else if (source === 'opensky') {
    // Without a login OpenSky only serves the last half day, two hours at a time, so the morning is
    // read in windows and the flights found in each are added together.
    const WINDOW = 2 * 3600
    const WINDOWS = 2
    const newest = Math.floor(Date.now() / 1000) - 3600
    const known = await icaoMap()
    // Anonymous callers get a small daily allowance, so only the busiest airports are read unless
    // the command names the ones it wants.
    const all = [...new Set(routes.flat())]
    const airports = only.length ? all : all.slice(0, 5)
    out.on = new Date((newest + 5.5 * 3600) * 1000).toISOString().slice(0, 10)
    console.log(`Reading the last ${(WINDOWS * WINDOW) / 3600} hours of real departures from OpenSky, for ${airports.length} airports. No key needed.`)
    for (const code of airports) {
      const icao = [...known].find(([, iata]) => iata === code)?.[0]
      if (!icao) continue
      process.stdout.write(`· ${code} `)
      const mine = {}
      let note = ''
      for (let w = 0; w < WINDOWS; w++) {
        const end = newest - w * WINDOW
        try {
          let found = await openskyAirport(icao, end - WINDOW, end, known)
          if (found === 'busy') {
            await wait(15000)
            found = await openskyAirport(icao, end - WINDOW, end, known)
          }
          if (found === 'busy') {
            note = 'rate limited by OpenSky; try again later'
            continue
          }
          for (const [key, rows] of Object.entries(found)) {
            const have = (mine[key] ??= [])
            for (const row of rows) if (!have.some((h) => h.carrier === row.carrier && h.number === row.number)) have.push(row)
          }
        } catch (err) {
          note = err.message
        }
        await wait(2000)
      }
      const keys = Object.keys(mine)
      for (const key of keys) {
        out.routes[key] = mine[key].sort((x, y) => x.departs - y.departs)
        got++
      }
      console.log(
        keys.length
          ? `${keys.length} routes, ${keys.reduce((n, k) => n + mine[k].length, 0)} flights`
          : note || 'nothing to our airports',
      )
    }
  } else {
    console.log(`Reading ${routes.length} routes from ${source}, for ${on}.`)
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
          // A key the service will not accept is not a route problem: nothing here will work, so
          // say so once and let the keyless source do the job instead.
          if (/invalid_access_key|invalid api key|401|403/i.test(err.message)) {
            console.log(`\n${source} would not accept the key in .env.local. Check it at your`)
            console.log('account page, or remove the line to use the keyless source.')
            console.log('Reading the keyless source instead.\n')
            return main.call(null, 'adsb')
          }
        }
        await wait(700)
      }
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
