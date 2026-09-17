import type { InputHTMLAttributes, ReactNode, Ref, TextareaHTMLAttributes } from "react"
import { cn } from "./cn"
import { useFieldControl } from "./field"

type ControlSize = "md" | "sm"

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  size?: ControlSize
  /** Tabular monospace — SKUs, keys, amounts. */
  mono?: boolean
  /** Icon rendered inside the control, before the text. */
  leadingIcon?: ReactNode
  invalid?: boolean
}

export function Input({ size = "md", mono, leadingIcon, invalid, className, ...rest }: InputProps) {
  const control = useFieldControl()
  const input = (
    <input
      {...control}
      aria-invalid={invalid ? true : control["aria-invalid"]}
      className={cn(
        "input",
        size === "sm" && "input--sm",
        mono && "num",
        !leadingIcon && className,
      )}
      {...rest}
    />
  )
  if (!leadingIcon) return input
  return (
    <span className={cn("input-wrap", className)}>
      <span className="input-wrap__icon" aria-hidden="true">
        {leadingIcon}
      </span>
      {input}
    </span>
  )
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  mono?: boolean
  invalid?: boolean
  /** For editors that move the caret themselves — the bold button, say. */
  ref?: Ref<HTMLTextAreaElement>
}

export function Textarea({ mono, invalid, className, ...rest }: TextareaProps) {
  const control = useFieldControl()
  return (
    <textarea
      {...control}
      aria-invalid={invalid ? true : control["aria-invalid"]}
      className={cn("input", "textarea", mono && "textarea--mono", className)}
      {...rest}
    />
  )
}
