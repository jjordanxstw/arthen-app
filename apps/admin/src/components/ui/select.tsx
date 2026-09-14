import { Check, ChevronDown } from "lucide-react"
import { Select as RadixSelect } from "radix-ui"
import type { ReactNode } from "react"
import { cn } from "./cn"
import { useFieldControl } from "./field"

export interface SelectOption {
  value: string
  label: ReactNode
  disabled?: boolean
}

export interface SelectProps {
  value: string
  onValueChange: (value: string) => void
  options: readonly SelectOption[]
  placeholder?: string
  disabled?: boolean
  size?: "md" | "sm"
  className?: string
  id?: string
  name?: string
  "aria-label"?: string
}

/**
 * Single-choice picker on Radix Select: typeahead, keyboard navigation and
 * a positioned popup that never clips inside scrolling tables. Option values
 * must be non-empty strings — use a sentinel such as `"all"` for "no filter".
 */
export function Select({
  value,
  onValueChange,
  options,
  placeholder,
  disabled,
  size = "md",
  className,
  id,
  name,
  "aria-label": ariaLabel,
}: SelectProps) {
  const control = useFieldControl()
  return (
    <RadixSelect.Root value={value} onValueChange={onValueChange} disabled={disabled} name={name}>
      <RadixSelect.Trigger
        {...control}
        id={id ?? control.id}
        aria-label={ariaLabel}
        className={cn("select", size === "sm" && "select--sm", className)}
      >
        <span className="select__value">
          <RadixSelect.Value placeholder={placeholder} />
        </span>
        <RadixSelect.Icon className="select__icon">
          <ChevronDown />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content className="popover select__content" position="popper" sideOffset={4}>
          <RadixSelect.Viewport className="select__viewport">
            {options.map((option) => (
              <RadixSelect.Item
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                className="select__item"
              >
                <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
                <RadixSelect.ItemIndicator className="select__check">
                  <Check />
                </RadixSelect.ItemIndicator>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  )
}
