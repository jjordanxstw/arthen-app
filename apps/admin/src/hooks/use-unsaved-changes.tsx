import { useBlocker } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { ConfirmDialog } from "@/components/ui"
import { copy } from "@/copy"

/**
 * Guards a dirty form against navigation — in-app links, the palette, back
 * and forward, and (through the router) the tab closing.
 *
 * The dialog itself is rendered once by `<UnsavedChangesDialog/>` in the
 * frame, fed through a tiny store, so a screen only has to call the hook.
 */

type Pending = { proceed: () => void; reset: () => void } | null

const listeners = new Set<(pending: Pending) => void>()
let pending: Pending = null
const publish = (next: Pending) => {
  pending = next
  for (const listener of listeners) listener(next)
}

let bypassOnce = false
/** For a save that then navigates: the next transition is not a question. */
export function bypassUnsavedGuard(): void {
  bypassOnce = true
}

export function useUnsavedChanges(dirty: boolean): void {
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty

  const blocker = useBlocker({
    shouldBlockFn: () => {
      if (bypassOnce) {
        bypassOnce = false
        return false
      }
      return dirtyRef.current
    },
    enableBeforeUnload: () => dirtyRef.current,
    withResolver: true,
  })

  useEffect(() => {
    if (blocker.status === "blocked") publish({ proceed: blocker.proceed, reset: blocker.reset })
    else publish(null)
  }, [blocker])

  // Unmounting (the screen changed) clears any question still open.
  useEffect(() => () => publish(null), [])
}

export function UnsavedChangesDialog() {
  const [current, setCurrent] = useState<Pending>(pending)
  useEffect(() => {
    listeners.add(setCurrent)
    return () => {
      listeners.delete(setCurrent)
    }
  }, [])
  return (
    <ConfirmDialog
      open={current !== null}
      onOpenChange={(open) => {
        if (!open) current?.reset()
      }}
      title={copy.unsaved.title}
      description={copy.unsaved.body}
      confirmLabel={copy.unsaved.leave}
      onConfirm={() => current?.proceed()}
    />
  )
}
