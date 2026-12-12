import { useMovies } from '../queries'

/** Says where the film data comes from. TMDB requires its logo and this exact sentence. */
export default function Footer() {
  const { data } = useMovies()
  if (!data) return null
  const real = data[0]?.source === 'tmdb'
  return (
    <footer className="border-t border-lav-2 bg-lav text-sm text-muted">
      <div className="mx-auto flex max-w-[84rem] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-6 sm:px-8">
        {real && (
          <>
            <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer" className="flex min-h-11 items-center">
              <img src="/cinema/tmdb-logo.svg" alt="The Movie Database (TMDB)" className="h-3.5 w-auto" />
            </a>
            <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
          </>
        )}
        <p>{real ? 'Theatres, showtimes and prices are demo data.' : 'Films, reviews, theatres, showtimes and prices are demo data.'}</p>
      </div>
    </footer>
  )
}
