// Downloads the real cinemas of every supported city, so the theatre list and the walkable
// theatre district are built from real places instead of invented ones.
//   npm run sync:theatres
//
// Google Places is used when GOOGLE_MAPS_API_KEY is in .env.local; it has the best coverage in
// India and brings ratings with it. Without a key, OpenStreetMap's Overpass API is asked instead:
// free and no key, but no ratings and patchier in smaller cities.
//
// The result is written to src/data/cinema/generated/theatres.json and is git-ignored: Google's
// terms only allow place data to be cached for a short while, so re-run this when it goes stale.

import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const OUT = path.join(ROOT, 'src/data/cinema/generated/theatres.json')
const env = path.join(ROOT, '.env.local')
if (existsSync(env)) process.loadEnvFile(env)

const key = process.env.GOOGLE_MAPS_API_KEY?.trim()
const only = process.argv.slice(2).filter((a) => !a.startsWith('-'))
const forceOsm = process.argv.includes('--osm')
/** How far around each city centre to look, in metres. */
const REACH = 26_000
/** Most cinemas kept per city: enough for a lively district, few enough to walk. */
const MOST = 14

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/** Overpass tells busy clients to come back later; these waits are long enough to be told twice. */
const BUSY = [429, 502, 503, 504]

async function ask(url, init, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) })
      if (res.ok) return res
      if (res.status === 401 || res.status === 403) {
        const body = await res.text()
        throw Object.assign(new Error(`Google refused the key (${res.status}). Check GOOGLE_MAPS_API_KEY and that Places API (New) and billing are on.\n${body.slice(0, 300)}`), { final: true })
      }
      if (i === tries) throw new Error(`${new URL(url).host} answered ${res.status}${BUSY.includes(res.status) ? ' (busy; try again in a few minutes)' : ''}`)
      // A busy public server needs real patience, not another request a second later.
      await wait(BUSY.includes(res.status) ? [6000, 20_000, 45_000][i - 1] ?? 45_000 : 700 * i)
      continue
    } catch (e) {
      if (e.final || i === tries) throw e
    }
    await wait(700 * i)
  }
}

// ------------------------------------------------------------------ The cities to look in

/** Read the city list straight out of the app, so the two can never drift apart. */
async function cities() {
  const source = await import('node:fs/promises').then((fs) => fs.readFile(path.join(ROOT, 'src/data/cinema/cities.ts'), 'utf8'))
  const out = []
  for (const m of source.matchAll(/c\('([^']+)',\s*'([^']+)',\s*'([^']+)',\s*([-\d.]+),\s*([-\d.]+)/g)) {
    out.push({ id: m[1], name: m[2], state: m[3], lat: Number(m[4]), lng: Number(m[5]) })
  }
  return only.length ? out.filter((c) => only.includes(c.id)) : out
}

// ------------------------------------------------------------------ Google Places (New)

const FIELDS = ['places.id', 'places.displayName', 'places.formattedAddress', 'places.shortFormattedAddress', 'places.location', 'places.rating', 'places.userRatingCount', 'places.primaryType'].join(',')

async function fromGoogle(city) {
  const found = new Map()
  for (const query of [`cinemas in ${city.name}, ${city.state}`, `movie theatres in ${city.name}`]) {
    let token
    for (let page = 0; page < 2; page++) {
      const res = await ask('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
        body: JSON.stringify({
          textQuery: query,
          includedType: 'movie_theater',
          pageSize: 20,
          ...(token ? { pageToken: token } : {}),
          locationBias: { circle: { center: { latitude: city.lat, longitude: city.lng }, radius: REACH } },
        }),
      })
      const data = await res.json()
      for (const p of data.places ?? []) {
        if (!p.location || !p.displayName?.text) continue
        found.set(p.id, {
          placeId: p.id,
          name: p.displayName.text,
          address: p.formattedAddress ?? p.shortFormattedAddress ?? '',
          short: p.shortFormattedAddress ?? '',
          lat: p.location.latitude,
          lng: p.location.longitude,
          rating: typeof p.rating === 'number' ? p.rating : null,
          reviews: p.userRatingCount ?? null,
        })
      }
      token = data.nextPageToken
      if (!token) break
      await wait(1200)
    }
  }
  return [...found.values()]
}

// ------------------------------------------------------------------ OpenStreetMap, when there is no key

const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
// Overpass rate-limits requests that don't say who is asking. A plain client name, nothing personal.
const AGENT = 'aura-cinema-site/0.1 (theatre location sync)'

async function fromOsm(city) {
  const q = `[out:json][timeout:60];(node["amenity"="cinema"](around:${REACH},${city.lat},${city.lng});way["amenity"="cinema"](around:${REACH},${city.lat},${city.lng}););out center tags;`
  let data
  for (const host of OVERPASS) {
    try {
      // A GET with the query in the URL: these servers answer POSTs with an XML error page.
      const res = await ask(`${host}?data=${encodeURIComponent(q)}`, { headers: { 'User-Agent': AGENT, Accept: 'application/json' } }, 4)
      const text = await res.text()
      let parsed
      try {
        parsed = JSON.parse(text)
      } catch {
        throw new Error(`answered with a page, not data: ${text.replace(/\s+/g, ' ').slice(0, 120)}`)
      }
      if (parsed.error) throw new Error(String(parsed.error).slice(0, 120))
      if (!parsed.elements) throw new Error(parsed.remark ? String(parsed.remark).slice(0, 120) : 'no data in the answer')
      data = parsed
      break
    } catch (e) {
      console.warn(`  ${new URL(host).host}: ${e.message}`)
    }
  }
  if (!data) throw new Error('No Overpass server answered')
  return (data.elements ?? [])
    .map((e) => {
      const at = e.center ?? e
      const name = e.tags?.name
      if (!name || typeof at.lat !== 'number') return null
      const t = e.tags
      const area = t['addr:suburb'] ?? t['addr:neighbourhood'] ?? t['addr:city_district'] ?? t['addr:city'] ?? ''
      const street = [t['addr:housenumber'], t['addr:street'], area].filter(Boolean).join(' ')
      return { placeId: `osm:${e.type}/${e.id}`, name, address: street, short: area, lat: at.lat, lng: at.lon, rating: null, reviews: null }
    })
    .filter(Boolean)
}

// ------------------------------------------------------------------ Tidying up

const km = (aLat, aLng, bLat, bLng) => {
  const r = Math.PI / 180
  const h = Math.sin(((bLat - aLat) * r) / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLng - aLng) * r) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')

/** The part of an address that reads like a neighbourhood. */
function areaOf(place, city) {
  if (place.short && !place.short.includes(',')) return place.short
  const parts = (place.short || place.address).split(',').map((s) => s.trim()).filter(Boolean)
  const cityAt = parts.findIndex((p) => plain(p).includes(plain(city.name)))
  const before = cityAt > 0 ? parts[cityAt - 1] : parts[parts.length > 2 ? parts.length - 3 : 0]
  const area = (before ?? '').replace(/\b\d{6}\b/g, '').replace(/^[-\s,]+|[-\s,]+$/g, '')
  return area && area.length < 34 ? area : city.name
}

function tidy(places, city) {
  const seen = new Set()
  return places
    .map((p) => ({ ...p, distanceKm: km(city.lat, city.lng, p.lat, p.lng) }))
    .filter((p) => {
      // Drop duplicates of the same multiplex and anything too far to belong to the city.
      const key = `${plain(p.name)}@${p.lat.toFixed(3)},${p.lng.toFixed(3)}`
      if (seen.has(key) || p.distanceKm > REACH / 1000) return false
      seen.add(key)
      return true
    })
    // Best-known first, then nearest, so the kept ones are the ones people look for.
    .sort((a, b) => (b.reviews ?? 0) - (a.reviews ?? 0) || a.distanceKm - b.distanceKm)
    .slice(0, MOST)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .map((p, i) => ({
      id: `${city.id}-${i + 1}`,
      cityId: city.id,
      placeId: p.placeId,
      name: p.name,
      area: areaOf(p, city),
      address: p.address,
      lat: Number(p.lat.toFixed(6)),
      lng: Number(p.lng.toFixed(6)),
      distanceKm: Number(p.distanceKm.toFixed(2)),
      rating: p.rating,
      reviews: p.reviews,
    }))
}

// ------------------------------------------------------------------ Run

const source = key && !forceOsm ? 'google' : 'osm'
if (source === 'osm') {
  console.log(forceOsm ? 'Asked for OpenStreetMap (--osm).' : 'No GOOGLE_MAPS_API_KEY in .env.local, so asking OpenStreetMap instead.')
}

// Overpass is a shared server and often answers "busy", so a run can be partial. Keep what an
// earlier run found for cities this one doesn't reach, instead of throwing it away.
let before = {}
if (existsSync(OUT)) {
  try {
    const old = JSON.parse(await readFile(OUT, 'utf8'))
    if (old.source === source) before = old.cities ?? {}
  } catch {
    // A half-written file from an interrupted run: start again.
  }
}

const list = await cities()
const out = { source, fetched: new Date().toISOString().slice(0, 10), cities: { ...before } }
let total = 0
for (const city of list) {
  try {
    const found = await (source === 'google' ? fromGoogle(city) : fromOsm(city))
    const kept = tidy(found, city)
    if (kept.length) out.cities[city.id] = kept
    total += kept.length
    const had = before[city.id]?.length ?? 0
    console.log(`${city.name.padEnd(20)} ${String(kept.length).padStart(2)} cinemas${kept.length ? '' : had ? `  (none found; keeping the ${had} from last time)` : '  (none found; the invented ones stay)'}`)
  } catch (e) {
    if (e.final) throw e
    console.warn(`${city.name.padEnd(20)} failed: ${e.message}`)
  }
  await wait(source === 'google' ? 200 : 2500)
}

await mkdir(path.dirname(OUT), { recursive: true })
await writeFile(OUT, `${JSON.stringify(out, null, 1)}\n`)
const kept = Object.values(out.cities).reduce((n, c) => n + c.length, 0)
console.log(`\n${total} cinemas downloaded now; ${kept} in ${Object.keys(out.cities).length} cities in the file, from ${source === 'google' ? 'Google Places' : 'OpenStreetMap'}.`)
console.log(`Written to ${path.relative(ROOT, OUT)}. Restart the dev server if it was running.`)
