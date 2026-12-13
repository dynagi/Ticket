import { gsap } from 'gsap'
import { Star, ThumbsUp } from 'lucide-react'
import { useRef, useState } from 'react'
import type { Movie } from '../../data/cinema/types'
import { useSaved } from '../saved'
import Dialog from './Dialog'
import { countUp, useEnter } from './enter'
import { btn, Chip, count, longDate, plural } from './kit'

function RateDialog({ movie, mine, onSave, onClose }: { movie: Movie; mine: number | null; onSave: (n: number) => void; onClose: () => void }) {
  const [score, setScore] = useState(mine)
  return (
    <Dialog title={`Rate ${movie.title}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (score) onSave(score)
        }}
      >
        <fieldset>
          <legend className="text-muted">How many out of 10?</legend>
          <div className="mt-4 grid grid-cols-5 gap-2">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <label key={n} className="cursor-pointer">
                <input type="radio" name="score" value={n} checked={score === n} onChange={() => setScore(n)} className="peer sr-only" />
                <span className="flex h-12 items-center justify-center gap-1 rounded-2xl border border-lav-2 font-semibold transition hover:border-grape peer-checked:border-grape peer-checked:bg-grape peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-grape-dark">
                  {n}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="mt-4 text-sm text-muted">Your rating is saved on this device only.</p>
        <button type="submit" disabled={!score} className={`${btn.primary} mt-5 w-full`}>
          Save rating
        </button>
      </form>
    </Dialog>
  )
}

/** A score out of 10 drawn as five stars. The number next to the name says the same in words. */
const Stars = ({ score }: { score: number }) => (
  <span aria-hidden="true" className="relative mt-2.5 block w-fit">
    <span className="flex gap-0.5 text-lav-2">{[0, 1, 2, 3, 4].map((i) => <Star key={i} className="h-4 w-4 fill-current" />)}</span>
    <span className="absolute inset-y-0 left-0 flex gap-0.5 overflow-hidden text-sun" style={{ width: `${score * 10}%` }}>
      {[0, 1, 2, 3, 4].map((i) => <Star key={i} className="h-4 w-4 shrink-0 fill-current" />)}
    </span>
  </span>
)

/** The score in five large stars that pop in one after another. */
const BigStars = ({ score }: { score: number }) => (
  <span aria-hidden="true" className="mt-2 flex gap-1">
    {[0, 1, 2, 3, 4].map((i) => (
      <span key={i} data-star className="relative block h-7 w-7">
        <Star className="h-7 w-7 fill-lav-2 text-lav-2" />
        <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${Math.max(0, Math.min(1, score / 2 - i)) * 100}%` }}>
          <Star className="h-7 w-7 fill-sun text-sun" />
        </span>
      </span>
    ))}
  </span>
)

/** Score, star split, hashtags and reviews. Parts the source doesn't report are left out. */
export default function Reviews({ movie }: { movie: Movie }) {
  const [mine, setMine] = useSaved<number | null>(`rating-${movie.id}`, null)
  const [rating, setRating] = useState(false)
  const [all, setAll] = useState(false)
  const root = useRef<HTMLElement>(null)
  useEnter(root, (t, el) => {
    const q = gsap.utils.selector(el)
    if (movie.votes > 0) countUp(t, q('[data-score]')[0], movie.rating, 0)
    const add = (what: string, from: gsap.TweenVars, at: number) => void (q(what).length && t.from(q(what), from, at))
    add('[data-star]', { scale: 0, rotate: -120, duration: 0.5, stagger: 0.09, ease: 'back.out(2.4)' }, 0.1)
    add('[data-bar]', { scaleX: 0, duration: 0.8, stagger: 0.08, ease: 'power3.out' }, 0.15)
    add('[data-tag]', { y: 26, opacity: 0, duration: 0.45, stagger: 0.06, ease: 'back.out(1.8)' }, 0.2)
    add('[data-review]', { rotateX: -55, y: 50, opacity: 0, transformPerspective: 900, transformOrigin: '50% 0%', duration: 0.7, stagger: 0.1, ease: 'power3.out' }, 0.3)
  })
  const reviews = all ? movie.reviews : movie.reviews.slice(0, 3)

  return (
    <section ref={root} aria-labelledby="reviews" className="mt-20">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="reviews" className="font-sora text-2xl font-bold sm:text-3xl">
          Reviews
          {movie.source === 'aura' && <span className="ml-3 rounded-full bg-sun px-3 py-1 align-middle font-inter text-sm font-semibold">Sample reviews</span>}
        </h2>
        <button type="button" onClick={() => setRating(true)} className={btn.light}>
          <Star className={`h-[18px] w-[18px] ${mine ? 'fill-sun text-sun' : 'text-accent'}`} aria-hidden="true" />
          {mine ? `You rated ${mine}/10` : 'Rate now'}
        </button>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[20rem_1fr]">
        <div className="self-start rounded-[28px] bg-lav p-6">
          {movie.votes > 0 ? (
            <>
              <p className="flex items-baseline gap-1">
                <span data-score className="font-sora text-6xl font-extrabold tabular-nums">{movie.rating.toFixed(1)}</span>
                <span className="text-lg text-muted">/10</span>
              </p>
              <BigStars score={movie.rating} />
              <p className="mt-1 text-[15px] text-muted">
                From {plural(movie.votes, 'vote')}
                {movie.source === 'tmdb' && ' on TMDB'}
              </p>
            </>
          ) : (
            <p className="font-semibold">No votes yet</p>
          )}
          {movie.starShares && (
            <dl className="mt-5 grid gap-2.5">
              {movie.starShares.map((share, i) => (
                <div key={i} className="grid grid-cols-[2.2rem_1fr_2.6rem] items-center gap-2 text-sm font-medium">
                  <dt className="flex items-center gap-1">
                    {5 - i}
                    <span className="sr-only">stars</span>
                    <Star className="h-3.5 w-3.5 fill-sun text-sun" aria-hidden="true" />
                  </dt>
                  <dd className="contents">
                    <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-lav-2">
                      <span data-bar className="block h-full origin-left rounded-full bg-accent" style={{ width: `${share}%` }} />
                    </span>
                    <span className="text-right">{share}%</span>
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div>
          {movie.hashtags.length > 0 && (
            <ul aria-label="Hashtags" className="mb-4 flex flex-wrap gap-2">
              {movie.hashtags.map((h) => (
                <li key={h} data-tag className="flex">
                  <Chip>{h}</Chip>
                </li>
              ))}
            </ul>
          )}
          {reviews.length ? (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {reviews.map((r) => (
                <li key={r.id} data-review className="flex flex-col rounded-card border border-lav-2 bg-paper p-5 shadow-soft">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold">{r.author}</h3>
                      <p className="text-sm text-muted">{longDate(r.date)}</p>
                    </div>
                    {r.score !== null && (
                      <p className="flex shrink-0 items-center gap-1 rounded-full bg-lav px-2.5 py-1 text-sm font-semibold">
                        <Star className="h-3.5 w-3.5 fill-sun text-sun" aria-hidden="true" />
                        {r.score}/10
                      </p>
                    )}
                  </div>
                  {r.score !== null && <Stars score={r.score} />}
                  <p className="mt-2.5 leading-relaxed">{r.text}</p>
                  {r.helpful !== null && (
                    <p className="mt-auto flex items-center gap-2 pt-4 text-sm text-muted">
                      <ThumbsUp className="h-4 w-4" aria-hidden="true" />
                      {count(r.helpful)} {r.helpful === 1 ? 'person' : 'people'} found this helpful
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-card bg-lav p-6 text-muted">Nobody has written a review yet.</p>
          )}
          {movie.reviews.length > 3 && !all && (
            <button type="button" onClick={() => setAll(true)} className={`${btn.light} mt-5`}>
              Show all {movie.reviews.length} reviews
            </button>
          )}
        </div>
      </div>
      {rating && (
        <RateDialog
          movie={movie}
          mine={mine}
          onSave={(n) => {
            setMine(n)
            setRating(false)
          }}
          onClose={() => setRating(false)}
        />
      )}
    </section>
  )
}
