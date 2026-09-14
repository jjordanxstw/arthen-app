import { Ellipsis } from "lucide-react"
import { DropdownMenu as RadixMenu } from "radix-ui"
import type { ComponentProps, ReactNode } from "react"
import { Button } from "./button"
import { cn } from "./cn"

export const DropdownMenu = RadixMenu.Root
export const DropdownMenuTrigger = RadixMenu.Trigger

export function DropdownMenuContent({
  children,
  align = "end",
  className,
}: {
  children: ReactNode
  align?: "start" | "center" | "end"
  className?: string
}) {
  return (
    <RadixMenu.Portal>
      <RadixMenu.Content className={cn("popover menu", className)} align={align} sideOffset={4}>
        {children}
      </RadixMenu.Content>
    </RadixMenu.Portal>
  )
}

export interface DropdownMenuItemProps extends ComponentProps<typeof RadixMenu.Item> {
  tone?: "danger"
  icon?: ReactNode
}

export function DropdownMenuItem({
  tone,
  icon,
  className,
  children,
  ...rest
}: DropdownMenuItemProps) {
  return (
    <RadixMenu.Item
      className={cn("menu__item", tone && `menu__item--${tone}`, className)}
      {...rest}
    >
      {icon ? (
        <span className="menu__icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children}
    </RadixMenu.Item>
  )
}

export function DropdownMenuSeparator() {
  return <RadixMenu.Separator className="menu__separator" />
}

export function DropdownMenuLabel({ children }: { children: ReactNode }) {
  return <RadixMenu.Label className="menu__label">{children}</RadixMenu.Label>
}

/** The "⋯" overflow menu at the end of a row. */
export function RowActions({ label, children }: { label: string; children: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label}>
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>{children}</DropdownMenuContent>
    </DropdownMenu>
  )
}
