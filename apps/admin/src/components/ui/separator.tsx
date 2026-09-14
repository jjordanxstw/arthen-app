import { Separator as RadixSeparator } from "radix-ui"
import { cn } from "./cn"

export function Separator({
  orientation = "horizontal",
  className,
}: {
  orientation?: "horizontal" | "vertical"
  className?: string
}) {
  return (
    <RadixSeparator.Root
      orientation={orientation}
      className={cn("separator", `separator--${orientation}`, className)}
    />
  )
}
