"use client"

import type { ReactNode } from "react"
import { useId } from "react"
import { cx } from "./button"

export interface FieldProps {
  label: ReactNode
  /** Render-prop so the control can wire id + aria-describedby itself. */
  children: (props: {
    id: string
    "aria-describedby": string | undefined
    invalid: boolean
  }) => ReactNode
  hint?: ReactNode
  error?: ReactNode
  required?: boolean
  className?: string
}

/** Label + control + hint/error with the ARIA plumbing done once. */
export function Field({ label, children, hint, error, required, className }: FieldProps) {
  const id = useId()
  const descriptionId = hint || error ? `${id}-desc` : undefined
  return (
    <div className={cx("ui-field", error ? "ui-field--invalid" : false, className)}>
      <label className="ui-field-label" htmlFor={id}>
        {label}
        {required ? (
          <span className="ui-field-required" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children({ id, "aria-describedby": descriptionId, invalid: Boolean(error) })}
      {error ? (
        <p className="ui-field-error" id={descriptionId} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="ui-field-hint" id={descriptionId}>
          {hint}
        </p>
      ) : null}
    </div>
  )
}
