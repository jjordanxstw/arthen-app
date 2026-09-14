import { Label } from "radix-ui"
import { createContext, type ReactNode, useContext, useId } from "react"
import { cn } from "./cn"

interface FieldContextValue {
  id: string
  describedBy: string | undefined
  invalid: boolean
}

const FieldContext = createContext<FieldContextValue | null>(null)

export interface FieldControlProps {
  id?: string
  "aria-describedby"?: string
  "aria-invalid"?: true
}

/**
 * Props a control spreads on its root element to wire itself to the
 * enclosing `Field` (label association, hint/error description, invalid
 * state). Outside a Field it returns nothing, so controls work standalone.
 */
export function useFieldControl(): FieldControlProps {
  const field = useContext(FieldContext)
  if (!field) return {}
  return {
    id: field.id,
    "aria-describedby": field.describedBy,
    "aria-invalid": field.invalid || undefined,
  }
}

export interface FieldProps {
  label: ReactNode
  children: ReactNode
  hint?: ReactNode
  error?: ReactNode
  required?: boolean
  className?: string
}

/** Label + control + hint/error, with the ARIA plumbing done once. */
export function Field({ label, children, hint, error, required, className }: FieldProps) {
  const id = useId()
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <FieldContext.Provider value={{ id, describedBy, invalid: Boolean(error) }}>
      <div className={cn("field", error ? "field--invalid" : false, className)}>
        <Label.Root className="field__label" htmlFor={id}>
          {label}
          {required ? (
            <span className="field__required" aria-hidden="true">
              *
            </span>
          ) : null}
        </Label.Root>
        {children}
        {error ? (
          <p id={`${id}-error`} className="field__error" role="alert">
            {error}
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className="field__hint">
            {hint}
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  )
}
