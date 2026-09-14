import { Tooltip as RadixTooltip } from "radix-ui"
import type { ReactNode } from "react"

export const TooltipProvider = RadixTooltip.Provider

export function Tooltip({
  content,
  children,
  side = "bottom",
}: {
  content: ReactNode
  /** A single focusable element. */
  children: ReactNode
  side?: "top" | "right" | "bottom" | "left"
}) {
  return (
    <RadixTooltip.Root>
      <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
      <RadixTooltip.Portal>
        <RadixTooltip.Content className="tooltip" side={side} sideOffset={6}>
          {content}
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  )
}
