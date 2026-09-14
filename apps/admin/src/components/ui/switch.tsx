import { Switch as RadixSwitch } from "radix-ui"
import { type ReactNode, useId } from "react"
import { cn } from "./cn"

export interface SwitchProps {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  /** Visible label. Omit only with an `aria-label`. */
  label?: ReactNode
  description?: ReactNode
  disabled?: boolean
  size?: "md" | "sm"
  className?: string
  "aria-label"?: string
}

/** On/off toggle for state that applies immediately (published, active, featured). */
export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled,
  size = "md",
  className,
  "aria-label": ariaLabel,
}: SwitchProps) {
  const id = useId()
  return (
    <div className={cn("switch", size === "sm" && "switch--sm", className)}>
      <RadixSwitch.Root
        id={id}
        className="switch__track"
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-label={ariaLabel}
      >
        <RadixSwitch.Thumb className="switch__thumb" />
      </RadixSwitch.Root>
      {label ? (
        <label htmlFor={id} className="switch__label">
          <span>{label}</span>
          {description ? <span className="switch__desc">{description}</span> : null}
        </label>
      ) : null}
    </div>
  )
}
