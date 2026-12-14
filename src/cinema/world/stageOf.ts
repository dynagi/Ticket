export type StageKind = 'city' | 'movies' | 'details' | 'theatres' | 'seats'

/** Which 3D world belongs behind an address under /cinema, if any. */
export function stageOf(pathname: string): StageKind | null {
  const p = pathname.split('/').filter(Boolean)
  if (p[1] === 'city') return 'city'
  if (p[2] === 'movies') return 'movies'
  if (p[2] === 'movie') return p.length === 4 ? 'details' : p[4] === 'theatres' ? 'theatres' : p[6] === 'seats' ? 'seats' : null
  return null
}
