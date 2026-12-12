import { Armchair } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { useBack } from '../nav'
import { useShow } from '../queries'
import { btn, clock, NotHere, Page, Skeleton } from '../ui/kit'

/** Where seat selection plugs in: `useShow` already gives it the film, theatre and show. */
export default function Seats() {
  const { city = '', movieId = '', showId = '' } = useParams()
  const { data, isPending } = useShow(city, movieId, showId)
  const back = useBack()

  if (isPending)
    return (
      <Page>
        <Skeleton className="mx-auto h-96 max-w-2xl" />
      </Page>
    )
  const started = data && new Date(data.show.start) < new Date()
  if (!data || started || data.show.availability === 'soldout')
    return (
      <NotHere title={started ? 'This show has started' : 'This show isn’t available'}>
        <p>Pick another time to carry on.</p>
        <Link to={`/cinema/${city}/movie/${movieId}/theatres`} className={`${btn.primary} mt-5`}>
          See showtimes
        </Link>
      </NotHere>
    )

  const { movie, theatre, show } = data
  const rows = [
    ['Theatre', `${theatre.name}, ${theatre.area}`],
    ['Date', new Date(show.start).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })],
    ['Time', clock(show.start)],
    ['Format', show.format],
    ['Price', `₹${show.price} a seat`],
  ]
  return (
    <div className="flex-1 bg-gradient-to-b from-lav to-white">
      <Page>
        <div className="mx-auto max-w-3xl text-center">
          <Armchair className="mx-auto h-12 w-12 text-grape" aria-hidden="true" />
          <h1 className="mt-3 font-sora text-3xl font-extrabold sm:text-4xl">3D seat selection coming next</h1>
          <p className="mt-3 text-lg text-muted">This is the show you picked.</p>
        </div>
        <div className="mx-auto mt-8 flex max-w-2xl flex-col items-center gap-7 rounded-[28px] border border-lav-2 bg-white p-6 shadow-soft sm:flex-row sm:p-8">
          <div className="w-36 shrink-0 perspective-[700px] sm:w-44">
            <img src={movie.posterUrl} alt="" className="aspect-[2/3] w-full rotate-y-[16deg] rounded-[20px] bg-lav-2 object-cover shadow-[20px_30px_40px_-20px_rgba(40,20,110,0.7)]" />
          </div>
          <div className="w-full min-w-0">
            <h2 className="font-sora text-2xl font-bold">{movie.title}</h2>
            <dl className="mt-4 grid grid-cols-[5.5rem_1fr] gap-y-2.5">
              {rows.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <button type="button" onClick={back} className={`${btn.light} mt-6`}>
              Pick another show
            </button>
          </div>
        </div>
      </Page>
    </div>
  )
}
