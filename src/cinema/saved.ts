import { useCallback, useState } from 'react'

// Choices kept on this device. Storage can be blocked (private windows), so every access is guarded.

export function readSaved<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(`aura-cinema-${key}`)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

export function writeSaved(key: string, value: unknown) {
  try {
    window.localStorage.setItem(`aura-cinema-${key}`, JSON.stringify(value))
  } catch {
    // Not remembered; everything still works for this visit.
  }
}

export function useSaved<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => readSaved(key, fallback))
  const save = useCallback(
    (next: T) => {
      setValue(next)
      writeSaved(key, next)
    },
    [key],
  )
  return [value, save] as const
}

/** A set of ids that can be switched on and off, such as favourite theatres. */
export function useSavedSet(key: string) {
  const [ids, save] = useSaved<string[]>(key, [])
  const toggle = (id: string) => save(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])
  return { has: (id: string) => ids.includes(id), toggle }
}
