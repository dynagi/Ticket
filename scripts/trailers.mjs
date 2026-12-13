// Finds each film's official trailer and writes the trailer map the site uses:
// src/data/cinema/generated/trailers.json. TMDB says which videos belong to a film; YouTube says who
// really published them. Anything that can't be confirmed is left out, with the reason noted.

import { existsSync, readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { ALSO_KNOWN_AS, CHANNELS, PREFERRED } from './trailer-channels.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
const OUT = path.join(ROOT, 'src/data/cinema/generated/trailers.json')
const MOST = 4
const LANGUAGES = 'en,hi,ta,te,ml,kn,mr,bn,pa,gu,null'

const env = path.join(ROOT, '.env.local')
if (existsSync(env)) process.loadEnvFile(env)

const plain = (s) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, '')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
async function ask(url, init, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) })
      if (res.status < 429) return res
    } catch (e) {
      if (i === tries) throw e
    }
    if (i === tries) throw new Error(`No answer from ${new URL(url).host}`)
    await wait(700 * i)
  }
}

/** Who published a video, by YouTube's own account. Null when it is gone, private or can't be shown on other sites. */
async function publisher(key) {
  const res = await ask(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${key}`)
  if (!res.ok) return null
  const { title, author_url } = await res.json()
  return { title, handle: decodeURIComponent(new URL(author_url).pathname.slice(1)) }
}

/** Every name the film goes by, so a title in another language still matches. */
function namesOf(film, details) {
  const all = [film.title, details.original_title, ...(details.alternative_titles?.titles ?? []).map((t) => t.title), ...(ALSO_KNOWN_AS[details.id] ?? [])]
  return [...new Set(all.map((t) => plain(t ?? '')).filter((t) => t.length > 1))]
}

const KIND = { Trailer: 0, Teaser: 1 }
/** Lower is better: trailers before teasers, the film's own language, then English; plain "official trailer" before spots and fan cuts. */
function order(v, language, preferred) {
  const at = preferred.indexOf(v.key)
  if (at >= 0) return -100 + at
  let n = KIND[v.type] * 20
  n += v.iso_639_1 === language ? 0 : v.iso_639_1 === 'en' ? 3 : v.iso_639_1 === 'hi' ? 4 : 6
  if (/\bfan\b|spot|\bx\b|international|\buk\b|glimpse|special look|behind|reaction/i.test(v.name)) n += 9
  if (!/trailer|teaser|title reveal/i.test(v.name)) n += 8
  return n
}

async function forFilm(film, previews) {
  const tmdbId = Number(/(\d+)$/.exec(film.id)[1])
  const res = await ask(`https://api.themoviedb.org/3/movie/${tmdbId}?append_to_response=videos,alternative_titles&include_video_language=${LANGUAGES}`, {
    headers: { Authorization: `Bearer ${process.env.TMDB_TOKEN?.trim()}`, accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`TMDB answered ${res.status} for ${film.title}`)
  const details = await res.json()
  const names = namesOf(film, details)
  const preferred = PREFERRED[tmdbId] ?? []
  const listed = details.videos.results.filter((v) => v.site === 'YouTube' && v.type in KIND)
  for (const key of preferred) if (!listed.some((v) => v.key === key)) listed.push({ key, type: 'Trailer', name: 'Official Trailer', iso_639_1: details.original_language, published_at: '', byHand: true })
  // Newest first among equals, so a final trailer beats an early one.
  listed.sort((a, b) => order(a, details.original_language, preferred) - order(b, details.original_language, preferred) || b.published_at.localeCompare(a.published_at))

  const trailers = []
  const rejected = []
  for (const v of listed.slice(0, 16)) {
    if (trailers.length === MOST) break
    // With a proper trailer in hand, short social clips add nothing.
    if (trailers.length && (/\bfan\b/i.test(v.name) || !/trailer|teaser|glimpse/i.test(v.name))) continue
    const by = await publisher(v.key)
    const no = (why) => rejected.push({ youtubeKey: v.key, name: v.name, channel: by?.handle ?? null, why })
    if (!by) no('not available on other sites')
    else if (!CHANNELS[by.handle]) no('channel not on the list')
    else if (!names.some((n) => plain(by.title).includes(n))) no("title doesn't name the film")
    else
      trailers.push({
        youtubeKey: v.key,
        name: v.name.replace(/\s+/g, ' ').trim(),
        kind: v.type.toLowerCase(),
        language: v.iso_639_1,
        channel: by.handle,
        publisher: CHANNELS[by.handle],
        source: v.byHand ? 'checked by hand' : 'TMDB',
      })
  }
  return {
    tmdbId,
    movieId: film.id,
    title: film.title,
    posterUrl: film.posterUrl,
    /** As listed in src/config/moviePreviews.ts when this was made. That file decides. */
    previewVideo: previews[tmdbId] ?? null,
    status: trailers[0] ? `official ${trailers[0].kind}` : 'unavailable',
    trailers,
    rejected,
  }
}

/** Preview files that are really there, by TMDB number. */
function previewVideos() {
  const text = readFileSync(path.join(ROOT, 'src/config/moviePreviews.ts'), 'utf8')
  const out = {}
  for (const [, id, video] of text.matchAll(/^\s*\{ movieId: '[^']*?(\d+)', video: '([^']+)'/gm)) if (existsSync(path.join(ROOT, 'public', video))) out[id] = video
  return out
}

export async function syncTrailers(films) {
  const previews = previewVideos()
  const list = []
  for (const f of films) {
    const entry = await forFilm(f, previews)
    list.push(entry)
    const best = entry.trailers[0]
    console.log(`${best ? `${entry.status.padEnd(16)}` : 'UNAVAILABLE     '} ${f.title}${best ? `: "${best.name}" from ${best.publisher}` : ''}`)
    for (const r of entry.rejected.filter((r) => r.why === 'channel not on the list')) console.log(`                 rejected "${r.name.slice(0, 50)}" from ${r.channel}`)
  }
  await writeFile(OUT, JSON.stringify({ checkedOn: new Date().toISOString().slice(0, 10), films: list }, null, 1))
  const count = (s) => list.filter((f) => f.status === s).length
  console.log(`\n${list.length} films: ${count('official trailer')} official trailers, ${count('official teaser')} official teasers, ${count('unavailable')} without one.`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  if (!process.env.TMDB_TOKEN?.trim()) {
    console.error('TMDB_TOKEN is empty. Paste the API Read Access Token into .env.local and run this again.')
    process.exit(1)
  }
  await syncTrailers(JSON.parse(readFileSync(path.join(ROOT, 'src/data/cinema/generated/tmdb.json'), 'utf8')))
}
