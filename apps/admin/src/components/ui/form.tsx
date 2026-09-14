import type { FormHTMLAttributes, HTMLAttributes, ReactNode } from "react"
import { cn } from "./cn"

/** Vertical stack of fields. Submits on Enter like a native form should. */
export function Form({ className, onSubmit, ...rest }: FormHTMLAttributes<HTMLFormElement>) {
  return (
    <form
      className={cn("form", className)}
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit?.(event)
      }}
      {...rest}
    />
  )
}

/** Fields side by side; wraps to one column when narrow. */
export function FormRow({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("form__row", className)} {...rest} />
}

/** A titled group of related fields inside a longer form. */
export function FormSection({
  title,
  description,
  children,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <fieldset className={cn("form__section", className)}>
      <legend className="form__legend">{title}</legend>
      {description ? <p className="form__section-desc">{description}</p> : null}
      {children}
    </fieldset>
  )
}

/** Non-field validation message for a whole form. */
export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p className="form__error" role="alert">
      {children}
    </p>
  )
}

/** Primary action first, then secondary — the row at the end of a form or dialog. */
export function ButtonRow({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("btn-row", className)} {...rest} />
}
