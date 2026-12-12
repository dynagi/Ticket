import { useMovies } from '../queries'

/** Says where the film data comes from. TMDB requires this exact sentence. */
export default function Footer() {
  const { data } = useMovies()
  if (!data) return null
  const real = data[0]?.source === 'tmdb'
  return (
    <footer className="border-t border-lav-2 bg-lav text-sm text-muted">
      <div className="mx-auto flex max-w-[84rem] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-6 sm:px-8">
        {real && (
          <>
            {/* TMDB also asks for its logo here: download it from themoviedb.org/about/logos-attribution. */}
            <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer" className="flex min-h-11 items-center font-semibold text-grape-dark underline underline-offset-4">
              Film data and images from TMDB
            </a>
            <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
          </>
        )}
        <p>{real ? 'Theatres, showtimes, formats and prices are demo data.' : 'Films, reviews, theatres, showtimes and prices are demo data.'}</p>
      </div>
    </footer>
  )
}
