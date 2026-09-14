import { Popover as RadixPopover } from "radix-ui"
import type { ReactNode } from "react"
import { cn } from "./cn"

export const Popover = RadixPopover.Root
export const PopoverTrigger = RadixPopover.Trigger

/** Anchored panel for pickers and small inline editors. */
export function PopoverContent({
  children,
  align = "start",
  className,
}: {
  children: ReactNode
  align?: "start" | "center" | "end"
  className?: string
}) {
  return (
    <RadixPopover.Portal>
      <RadixPopover.Content className={cn("popover", className)} align={align} sideOffset={4}>
        {children}
      </RadixPopover.Content>
    </RadixPopover.Portal>
  )
}
