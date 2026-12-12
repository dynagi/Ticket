import { useId, useMemo, useState, type FormEvent } from 'react'
import { matchCategories, type CategoryId } from '../data/categories'
import { selectCategory } from '../store/useAuraStore'

export default function SearchBar() {
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const inputId = useId()
  const listId = useId()

  const matches = useMemo(() => matchCategories(query), [query])
  const showSuggestions = focused && matches.length > 0

  const go = (id: CategoryId) => {
    selectCategory(id)
    setQuery('')
    setMessage(null)
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const q = query.trim()
    if (!q) {
      setMessage('Type what you want to book, like “movies” or “flights”.')
      return
    }
    if (matches[0]) go(matches[0].id)
    else setMessage(`Nothing matches “${q}”. Try flights, trains, buses, movies, hotels or events.`)
  }

  return (
    <form role="search" onSubmit={onSubmit} className="relative">
      <label htmlFor={inputId} className="sr-only">
        Search bookings
      </label>
      <div className="flex items-center gap-2 rounded-full border border-gold/40 bg-umber/70 p-1.5 pl-5 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.7)] backdrop-blur-md transition focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/50">
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-gold" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" strokeLinecap="round" />
        </svg>
        <input
          id={inputId}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setMessage(null)
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Search flights, buses, movies, hotels and events..."
          autoComplete="off"
          aria-describedby={message ? `${inputId}-msg` : undefined}
          aria-controls={showSuggestions ? listId : undefined}
          // The whole pill shows the focus ring (focus-within), so the input itself doesn't need one.
          className="min-w-0 flex-1 bg-transparent py-2.5 text-base text-ivory outline-none placeholder:text-ivory/50 focus-visible:outline-none"
        />
        <button
          type="submit"
          className="shrink-0 rounded-full bg-gold px-5 py-2.5 font-semibold text-umber transition hover:bg-gold-bright"
        >
          Search
        </button>
      </div>

      {showSuggestions && (
        <ul
          id={listId}
          aria-label="Matching categories"
          className="absolute inset-x-0 top-full z-10 mt-2 overflow-hidden rounded-2xl border border-gold/30 bg-umber/95 py-1 shadow-2xl backdrop-blur-md"
        >
          {matches.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                // Keep focus in the input so the list doesn't close before the click lands.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(c.id)}
                className="flex w-full items-center gap-3 px-5 py-3 text-left text-ivory transition hover:bg-gold/10 focus-visible:bg-gold/10"
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} aria-hidden="true" />
                {c.name}
                <span className="ml-auto text-sm text-ivory/55">Go to shop</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {message && (
        <p id={`${inputId}-msg`} role="status" className="mt-2 px-5 text-sm text-ivory/80">
          {message}
        </p>
      )}
    </form>
  )
}
