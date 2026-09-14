import { Check } from "lucide-react"
import { Checkbox as RadixCheckbox } from "radix-ui"
import { type ReactNode, useId } from "react"
import { cn } from "./cn"

export interface CheckboxProps {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  /** Visible label. Omit only with an `aria-label` (e.g. inside a table cell). */
  label?: ReactNode
  description?: ReactNode
  disabled?: boolean
  className?: string
  "aria-label"?: string
}

export function Checkbox({
  checked,
  onCheckedChange,
  label,
  description,
  disabled,
  className,
  "aria-label": ariaLabel,
}: CheckboxProps) {
  const id = useId()
  return (
    <div className={cn("checkbox", className)}>
      <RadixCheckbox.Root
        id={id}
        className="checkbox__box"
        checked={checked}
        onCheckedChange={(next) => onCheckedChange(next === true)}
        disabled={disabled}
        aria-label={ariaLabel}
      >
        <RadixCheckbox.Indicator className="checkbox__indicator">
          <Check />
        </RadixCheckbox.Indicator>
      </RadixCheckbox.Root>
      {label ? (
        <label htmlFor={id} className="checkbox__label">
          <span>{label}</span>
          {description ? <span className="checkbox__desc">{description}</span> : null}
        </label>
      ) : null}
    </div>
  )
}
