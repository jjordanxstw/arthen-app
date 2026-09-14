import { useCallback, useState } from "react"

/**
 * `useState` mirrored to localStorage. `isValid` guards against stale or
 * tampered values; storage failures (private mode) degrade to plain state.
 */
export function useStoredState<T extends string>(
  key: string,
  fallback: T,
  isValid: (value: string) => value is T,
): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key)
      return stored !== null && isValid(stored) ? stored : fallback
    } catch {
      return fallback
    }
  })

  const set = useCallback(
    (next: T) => {
      setValue(next)
      try {
        localStorage.setItem(key, next)
      } catch {
        // Storage unavailable: the choice simply does not persist.
      }
    },
    [key],
  )

  return [value, set]
}
