import { Command as Cmdk } from "cmdk"
import { Search } from "lucide-react"
import { Dialog as RadixDialog } from "radix-ui"
import type { ComponentProps, ReactNode } from "react"
import { cn } from "./cn"

/** Modal wrapper for a cmdk command list, styled like the rest of the kit. */
export function CommandDialog({
  open,
  onOpenChange,
  label,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  label: string
  children: ReactNode
}) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="overlay" />
        <RadixDialog.Content className="cmd" aria-describedby={undefined}>
          <RadixDialog.Title className="sr-only">{label}</RadixDialog.Title>
          <Cmdk label={label} className="cmd__root">
            {children}
          </Cmdk>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}

export function CommandInput(props: ComponentProps<typeof Cmdk.Input>) {
  return (
    <div className="cmd__input-wrap">
      <Search aria-hidden="true" />
      <Cmdk.Input className="cmd__input" {...props} />
    </div>
  )
}

export function CommandList({ className, ...rest }: ComponentProps<typeof Cmdk.List>) {
  return <Cmdk.List className={cn("cmd__list", className)} {...rest} />
}

export function CommandEmpty({ className, ...rest }: ComponentProps<typeof Cmdk.Empty>) {
  return <Cmdk.Empty className={cn("cmd__empty", className)} {...rest} />
}

export function CommandGroup({ className, ...rest }: ComponentProps<typeof Cmdk.Group>) {
  return <Cmdk.Group className={cn("cmd__group", className)} {...rest} />
}

export function CommandItem({
  icon,
  shortcut,
  children,
  className,
  ...rest
}: ComponentProps<typeof Cmdk.Item> & { icon?: ReactNode; shortcut?: ReactNode }) {
  return (
    <Cmdk.Item className={cn("cmd__item", className)} {...rest}>
      {icon ? (
        <span className="cmd__icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span className="cmd__text">{children}</span>
      {shortcut ? <span className="cmd__shortcut">{shortcut}</span> : null}
    </Cmdk.Item>
  )
}
