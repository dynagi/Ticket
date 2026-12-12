import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { Search } from 'lucide-react'
import { isBookable, matchCategories, type CategoryId } from '../data/categories'
import { selectCategory } from '../store/useAuraStore'
import CategoryIcon from './CategoryIcon'

/** Finds a shop by what is sold there, then walks to it. */
export default function SearchBar({ onGo }: { onGo?: () => void }) {
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const inputId = useId()
  const listId = useId()
  const form = useRef<HTMLFormElement>(null)

  const matches = useMemo(() => matchCategories(query), [query])
  const showSuggestions = focused && matches.length > 0

  // The hint goes away by itself, or when the visitor looks elsewhere.
  useEffect(() => {
    if (!message) return
    const t = window.setTimeout(() => setMessage(null), 7000)
    return () => window.clearTimeout(t)
  }, [message])

  const go = (id: CategoryId) => {
    selectCategory(id)
    setQuery('')
    setMessage(null)
    ;(document.activeElement as HTMLElement | null)?.blur()
    onGo?.()
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const q = query.trim()
    if (!q) setMessage('Type what you want to book, like “movies” or “flights”.')
    else if (matches[0]) go(matches[0].id)
    else setMessage(`Nothing matches “${q}”. Try flights, trains, buses, movies, hotels or events.`)
  }

  return (
    <form
      ref={form}
      role="search"
      onSubmit={onSubmit}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!form.current?.contains(e.relatedTarget)) setFocused(false)
      }}
      className="relative"
    >
      <label htmlFor={inputId} className="sr-only">
        Search the city
      </label>
      <div className="flex h-11 items-center rounded-full border border-ivory/20 bg-umber/70 pl-4 pr-1 backdrop-blur-md transition focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/50">
        <input
          id={inputId}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setMessage(null)
          }}
          placeholder="Search movies, hotels…"
          autoComplete="off"
          aria-describedby={message ? `${inputId}-msg` : undefined}
          aria-controls={showSuggestions ? listId : undefined}
          // The whole pill shows the focus ring (focus-within), so the input itself doesn't need one.
          className="h-full w-full min-w-0 flex-1 bg-transparent text-[15px] text-ivory outline-none placeholder:text-ivory/70 focus-visible:outline-none"
        />
        <button type="submit" aria-label="Search" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ivory transition hover:bg-ivory/10">
          <Search className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
      </div>

      {showSuggestions && (
        <ul id={listId} aria-label="Matching shops" className="absolute inset-x-0 top-full z-10 mt-2 min-w-72 overflow-hidden rounded-2xl border border-ivory/15 bg-umber/95 py-1 shadow-2xl backdrop-blur-md">
          {matches.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                // Keep focus in the input so the list doesn't close before the click lands.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(c.id)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left text-ivory transition hover:bg-ivory/10 focus-visible:bg-ivory/10 focus-visible:-outline-offset-2"
              >
                <span className="grid h-8 w-8 place-items-center rounded-lg text-[#0b1226]" style={{ background: c.glow }}>
                  <CategoryIcon id={c.id} className="h-5 w-5" />
                </span>
                <span>
                  <span className="block font-semibold leading-tight">{c.name}</span>
                  <span className="text-[13px] text-ivory/75">{c.shopName}</span>
                </span>
                <span className="ml-auto text-[13px] text-ivory/75">{isBookable(c.id) ? 'Open now' : 'Coming soon'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {message && (
        <p id={`${inputId}-msg`} role="status" className="absolute inset-x-0 top-full z-10 mt-2 min-w-72 rounded-2xl border border-ivory/15 bg-umber/95 px-4 py-3 text-[15px] text-ivory">
          {message}
        </p>
      )}
    </form>
  )
}
