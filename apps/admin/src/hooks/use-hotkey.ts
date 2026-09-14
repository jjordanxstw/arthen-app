import { useEffect, useRef } from "react"

/**
 * Global keyboard shortcut. With `mod`, the key must be pressed with Ctrl
 * (Windows/Linux) or ⌘ (macOS); without it, only the bare key fires.
 */
export function useHotkey(key: string, handler: () => void, { mod = false } = {}): void {
  const latest = useRef(handler)
  useEffect(() => {
    latest.current = handler
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== key) return
      if (mod !== (event.metaKey || event.ctrlKey)) return
      event.preventDefault()
      latest.current()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [key, mod])
}
