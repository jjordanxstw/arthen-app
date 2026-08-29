"use client"

import type { ReactNode } from "react"
import { useEffect, useId, useRef } from "react"
import { cx } from "./button"

interface ModalBaseProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  children: ReactNode
  /** Hide the visible heading but keep it for screen readers. */
  hideTitle?: boolean
  className?: string
}

/**
 * Built on the native <dialog>, which gives focus trapping, inert background,
 * top-layer stacking and Escape-to-close for free. Backdrop click closes.
 */
function ModalBase({
  open,
  onClose,
  title,
  children,
  hideTitle,
  className,
  variant,
}: ModalBaseProps & { variant: "dialog" | "drawer" }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: backdrop click is a pointer affordance; keyboard users close via Escape (onCancel)
    <dialog
      ref={ref}
      className={cx("ui-modal", `ui-modal--${variant}`, className)}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose()
      }}
    >
      <div className="ui-modal-inner">
        <header className="ui-modal-header">
          <h2 id={titleId} className={cx("ui-modal-title", hideTitle && "ui-visually-hidden")}>
            {title}
          </h2>
          <button type="button" className="ui-modal-close" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
              <path
                d="M5 5l10 10M15 5L5 15"
                stroke="currentColor"
                strokeWidth="1"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>
        <div className="ui-modal-body" data-lenis-prevent>
          {children}
        </div>
      </div>
    </dialog>
  )
}

export function Dialog(props: ModalBaseProps) {
  return <ModalBase {...props} variant="dialog" />
}

/** Slides in from the right (cart drawer, admin order detail). */
export function Drawer(props: ModalBaseProps) {
  return <ModalBase {...props} variant="drawer" />
}
