import { Tabs as RadixTabs } from "radix-ui"
import type { ComponentProps } from "react"
import { cn } from "./cn"

export const Tabs = RadixTabs.Root

export function TabsList({ className, ...rest }: ComponentProps<typeof RadixTabs.List>) {
  return <RadixTabs.List className={cn("tabs__list", className)} {...rest} />
}

export function TabsTrigger({ className, ...rest }: ComponentProps<typeof RadixTabs.Trigger>) {
  return <RadixTabs.Trigger className={cn("tabs__trigger", className)} {...rest} />
}

export function TabsContent({ className, ...rest }: ComponentProps<typeof RadixTabs.Content>) {
  return <RadixTabs.Content className={cn("tabs__content", className)} {...rest} />
}
