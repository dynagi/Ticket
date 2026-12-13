import { useDeferredValue, useMemo, useState } from 'react'
import { FORMATS, type Movie } from '../../data/cinema/types'
import { useMovies } from '../queries'
import { makeSections, type Look, type Section } from './hall'

const FIRST = ['Hindi', 'English', 'Marathi', 'Telugu', 'Tamil']
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** The lobby's films: four sections, or whatever matches the search and filters. Shared by the 3D hall and the simple view. */
export function useLobby() {
  const { data } = useMovies()
  const films = useMemo(() => data ?? [], [data])
  const [look, setLook] = useState<Look>('featured')
  const [query, setQuery] = useState('')
  const [language, setLanguage] = useState('')
  const [format, setFormat] = useState('')
  const asked = fold(useDeferredValue(query))

  const sections = useMemo(() => makeSections(films), [films])
  const languages = useMemo(() => {
    const known = [...new Set(films.flatMap((m) => m.languages))]
    return [...FIRST.filter((l) => known.includes(l)), ...known.filter((l) => !FIRST.includes(l)).sort()]
  }, [films])
  const formats = useMemo(() => FORMATS.filter((f) => films.some((m) => m.formats.includes(f))), [films])

  const searching = Boolean(asked || language || format)
  const found = useMemo((): Movie[] => {
    if (!searching) return []
    return films
      .filter((m) => (!language || m.languages.includes(language)) && (!format || (m.formats as string[]).includes(format)))
      .filter((m) => !asked || fold([m.title, ...m.genres, ...m.cast.slice(0, 5).map((p) => p.name)].join(' ')).includes(asked))
      .sort((a, b) => Number(fold(b.title).startsWith(asked)) - Number(fold(a.title).startsWith(asked)) || b.popularity - a.popularity)
      .slice(0, 12)
  }, [films, searching, asked, language, format])

  const section: Section = sections.find((s) => s.id === look) ?? sections[0]
  const shown = searching ? found : section.films
  return {
    films,
    sections,
    section,
    look,
    setLook,
    shown,
    searching,
    /** Changes when a different group of posters should come in. */
    key: shown.length ? `${searching ? 'found' : look}:${shown.map((m) => m.id).join()}` : '',
    query,
    setQuery,
    languages,
    language,
    setLanguage,
    formats,
    format,
    setFormat,
    clear: () => {
      setQuery('')
      setLanguage('')
      setFormat('')
    },
  }
}
export type LobbyState = ReturnType<typeof useLobby>
