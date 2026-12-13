import { Search, X } from 'lucide-react'
import { useId } from 'react'
import { Choice } from '../ui/shows'
import type { LobbyState } from './useLobby'

/** Search by name, person or genre, with the same language and format filters as the film gallery. */
export default function Finder({ lobby, dark = false }: { lobby: LobbyState; dark?: boolean }) {
  const id = useId()
  return (
    <div role="search" className="flex flex-wrap items-center justify-center gap-2 [&_select]:max-sm:w-34 [&_select]:max-sm:pl-3 [&_select]:max-sm:pr-7 [&_select]:max-sm:text-sm">
      <div className="relative max-sm:w-full">
        <label htmlFor={id} className="sr-only">
          Find a film by name, person or genre
        </label>
        <Search className={`pointer-events-none absolute left-4 z-10 top-1/2 h-[18px] w-[18px] -translate-y-1/2 ${dark ? 'text-sun' : 'text-grape'}`} aria-hidden="true" />
        <input
          id={id}
          value={lobby.query}
          onChange={(e) => lobby.setQuery(e.target.value)}
          onKeyDown={(e) => {
            // First Esc clears the box; the next one leaves the lobby.
            if (e.key === 'Escape' && lobby.query) {
              e.preventDefault()
              lobby.setQuery('')
            }
          }}
          placeholder="Find a film"
          autoComplete="off"
          className={`h-11 w-full rounded-full border pl-11 pr-11 text-base sm:w-52 ${dark ? 'border-white/25 bg-[#120a33]/80 text-white backdrop-blur-md placeholder:text-white/70' : 'border-lav-2 bg-white text-navy placeholder:text-muted'}`}
        />
        {lobby.query && (
          <button type="button" aria-label="Clear search" onClick={() => lobby.setQuery('')} className="absolute right-0 top-0 grid h-11 w-11 place-items-center rounded-full">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
      <Choice label="Language" any="Any language" options={lobby.languages.map((l) => ({ id: l, label: l }))} value={lobby.language} onPick={(v) => lobby.setLanguage(v ?? '')} />
      <Choice label="Format" any="Any format" options={lobby.formats.map((f) => ({ id: f, label: f }))} value={lobby.format} onPick={(v) => lobby.setFormat(v ?? '')} />
    </div>
  )
}
