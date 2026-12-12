// Downloads the films now showing in India from TMDB, with their posters and cast photos.
//   npm run sync:tmdb
// Reads TMDB_TOKEN (the "API Read Access Token") from .env.local. The token is only used here,
// so it never reaches the browser or the repository. The results are git-ignored.

import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const IMAGES = path.join(ROOT, 'public/cinema/tmdb')
const OUT = path.join(ROOT, 'src/data/cinema/generated')
const WANTED = 18
const UPCOMING = 12
const today = new Date().toISOString().slice(0, 10)
const GENRES_SHOWN = 3

const env = path.join(ROOT, '.env.local')
if (existsSync(env)) process.loadEnvFile(env)
const token = process.env.TMDB_TOKEN?.trim()
if (!token) {
  console.error('TMDB_TOKEN is empty. Paste the API Read Access Token into .env.local and run this again.')
  process.exit(1)
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function get(url, init, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) })
      if (res.ok) return res
      if (res.status === 401) throw Object.assign(new Error('TMDB did not accept the token. Check it in .env.local.'), { final: true })
      if (res.status === 404) throw Object.assign(new Error(`Not found: ${new URL(url).pathname}`), { final: true })
      throw new Error(`TMDB answered ${res.status}`)
    } catch (e) {
      if (e.final || i === tries) throw e
      await wait(600 * i)
    }
  }
}
const api = async (route, params = {}) => {
  const url = `https://api.themoviedb.org/3${route}?${new URLSearchParams({ language: 'en-IN', ...params })}`
  return (await get(url, { headers: { Authorization: `Bearer ${token}`, accept: 'application/json' } })).json()
}

const kept = new Set()
async function image(size, file) {
  if (!file) return null
  const name = `${size}-${path.basename(file)}`
  kept.add(name)
  const target = path.join(IMAGES, name)
  if (!existsSync(target)) {
    try {
      const res = await get(`https://image.tmdb.org/t/p/${size}${file}`)
      await writeFile(target, Buffer.from(await res.arrayBuffer()))
    } catch {
      return null
    }
  }
  return `/cinema/tmdb/${name}`
}

const languageName = new Intl.DisplayNames(['en'], { type: 'language' })
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const round = (n) => Math.round(n * 10) / 10

/** Review text comes as markdown, often long. Keep the opening, cut at a sentence or word. */
function shorten(text, max = 260) {
  const plain = text
    .replace(/<[^>]+>/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_#>`~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (plain.length <= max) return plain
  const cut = plain.slice(0, max)
  const sentence = cut.lastIndexOf('. ')
  return sentence > max * 0.5 ? cut.slice(0, sentence + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`
}

/** TMDB doesn't say which formats a film plays in. These are demo data, like the showtimes. */
function demoFormats(film, genres) {
  const big = genres.some((g) => ['Action', 'Adventure', 'Science Fiction', 'Fantasy', 'Animation'].includes(g))
  const formats = ['2D']
  if (big) formats.push('3D')
  if (big && film.id % 3 !== 1) formats.push('IMAX 3D')
  if (big && film.id % 4 === 0) formats.push('4DX')
  if (film.id % 2 === 0) formats.push('Dolby Atmos')
  return formats
}

const JOBS = { Director: 'Director', Screenplay: 'Writer', Writer: 'Writer', 'Original Music Composer': 'Music', 'Director of Photography': 'Cinematography', Editor: 'Editor', Producer: 'Producer' }

async function film(id) {
  const d = await api(`/movie/${id}`, { append_to_response: 'credits,release_dates,reviews,videos,keywords', include_video_language: 'en,hi,ta,te,ml,kn,mr,null' })
  if (!d.poster_path || !d.overview || d.adult) return null
  const genres = d.genres.map((g) => g.name)
  const inIndia = d.release_dates.results.find((r) => r.iso_3166_1 === 'IN')?.release_dates ?? []
  const people = []
  for (const c of d.credits.crew) {
    const role = JOBS[c.job]
    if (role && !people.some((p) => p.name === c.name) && people.filter((p) => p.role === role).length < 2) people.push({ name: c.name, role, file: c.profile_path })
  }
  people.sort((a, b) => Object.values(JOBS).indexOf(a.role) - Object.values(JOBS).indexOf(b.role))
  const person = async (p) => ({ name: p.name, role: p.role, photoUrl: await image('w185', p.file) })
  const posterUrl = await image('w500', d.poster_path)
  if (!posterUrl) return null
  const trailers = d.videos.results
    .filter((v) => v.site === 'YouTube' && ['Trailer', 'Teaser'].includes(v.type))
    .sort((a, b) => (a.type === b.type ? Number(b.official) - Number(a.official) : a.type === 'Trailer' ? -1 : 1))
    .slice(0, 4)
  const releaseDate = (inIndia.map((r) => r.release_date).sort()[0] ?? d.release_date).slice(0, 10)
  return {
    id: `${slug(d.title) || 'film'}-${d.id}`,
    title: d.title.replace(/\s+/g, ' ').trim(),
    tagline: d.tagline ?? '',
    posterUrl,
    clipUrl: null,
    backdropUrl: (await image('w1280', d.backdrop_path)) ?? posterUrl,
    durationMin: d.runtime ?? 0,
    genres: genres.slice(0, GENRES_SHOWN).map((g) => (g === 'Science Fiction' ? 'Sci-Fi' : g)),
    certificate: inIndia.map((r) => r.certification).find(Boolean) ?? null,
    formats: demoFormats(d, genres),
    languages: [languageName.of(d.original_language) ?? d.original_language],
    rating: round(d.vote_average),
    votes: d.vote_count,
    interested: null,
    releaseDate,
    status: releaseDate > today ? 'upcoming' : 'now',
    popularity: Math.round(d.popularity * 10) / 10,
    summary: d.overview,
    cast: await Promise.all(d.credits.cast.slice(0, 16).map((c) => person({ name: c.name, role: c.character?.replace(/\s*\((voice|uncredited)\)/gi, '') ?? '', file: c.profile_path }))),
    crew: await Promise.all(people.slice(0, 8).map(person)),
    reviews: d.reviews.results.slice(0, 9).map((r) => ({
      id: r.id,
      author: r.author,
      date: r.created_at.slice(0, 10),
      score: r.author_details?.rating ?? null,
      text: shorten(r.content),
      helpful: null,
    })),
    starShares: null,
    hashtags: d.keywords.keywords.slice(0, 5).map((k) => `#${k.name.replace(/(^|[^a-z0-9])([a-z0-9])/gi, (_, __, c) => c.toUpperCase()).replace(/[^A-Za-z0-9]/g, '')}`).filter((h) => h.length > 2 && h.length < 24),
    trailers: trailers.map((v) => ({ id: v.id, title: v.name, youtubeId: v.key, clipUrl: null })),
    source: 'tmdb',
  }
}

await mkdir(IMAGES, { recursive: true })
await mkdir(OUT, { recursive: true })

const INDIAN = ['hi', 'ta', 'te', 'ml', 'kn', 'mr', 'bn', 'pa', 'gu']
const usable = (m, i, all) => m.poster_path && m.backdrop_path && m.overview && all.findIndex((x) => x.id === m.id) === i

/** Fetches films from a ready-sorted list until there are enough of the kind wanted. */
async function collect(queue, wanted, status, taken) {
  const out = []
  for (const m of queue) {
    if (out.length === wanted) break
    if (taken.has(m.id)) continue
    const f = await film(m.id)
    if (!f || f.status !== status) continue
    taken.add(m.id)
    out.push(f)
    console.log(`${status === 'now' ? 'Now showing' : 'Coming soon'}: ${f.title}`)
  }
  return out
}

const list = async (pages, route, params) => (await Promise.all(pages.map((page) => api(route, { ...params, page: String(page) })))).flatMap((p) => p.results).filter(usable)
const taken = new Set()

const found = await list([1, 2, 3, 4], '/movie/now_playing', { region: 'IN' })
// Films from India first in line, so the list isn't only Hollywood, but keep both.
const indian = found.filter((m) => INDIAN.includes(m.original_language))
const others = found.filter((m) => m.original_language === 'en')
const queue = []
for (let i = 0; i < Math.max(indian.length, others.length); i++) queue.push(...[indian[i], others[i]].filter(Boolean))
const now = await collect(queue, WANTED, 'now', taken)

// Cinema releases in India over the next three months, most awaited first.
const until = new Date(Date.now() + 92 * 86_400_000).toISOString().slice(0, 10)
const next = await list([1, 2, 3], '/discover/movie', { region: 'IN', 'release_date.gte': today, 'release_date.lte': until, with_release_type: '2|3', sort_by: 'popularity.desc' })
const soon = await collect(next.filter((m) => [...INDIAN, 'en'].includes(m.original_language)), UPCOMING, 'upcoming', taken)
soon.sort((a, b) => a.releaseDate.localeCompare(b.releaseDate))

const films = [...now, ...soon]
if (now.length < 5) {
  console.error(`Only ${films.length} usable films came back, so nothing was changed.`)
  process.exit(1)
}

await writeFile(path.join(OUT, 'tmdb.json'), JSON.stringify(films, null, 1))
await writeFile(path.join(ROOT, 'public/cinema/tmdb/about.txt'), `Images from TMDB (https://www.themoviedb.org), fetched ${new Date().toISOString().slice(0, 10)}. Not for redistribution.\n`)
// Clear out pictures of films that have left cinemas.
for (const f of await readdir(IMAGES)) if (!kept.has(f) && f !== 'about.txt') await rm(path.join(IMAGES, f))
console.log(`Saved ${films.length} films. Restart or refresh the site to see them.`)
