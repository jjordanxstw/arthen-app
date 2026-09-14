import { X } from "lucide-react"
import { Dialog as RadixDialog } from "radix-ui"
import type { ReactNode } from "react"
import { copy } from "@/copy"
import { Button } from "./button"
import { cn } from "./cn"

export const Dialog = RadixDialog.Root
export const DialogTrigger = RadixDialog.Trigger
export const DialogClose = RadixDialog.Close

export type DialogSize = "sm" | "md" | "lg" | "xl"

interface ModalContentProps {
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  /** Buttons row pinned under the scrolling body. */
  footer?: ReactNode
  /** Keep the title for screen readers only. */
  hideTitle?: boolean
  className?: string
}

function ModalContent({
  title,
  description,
  children,
  footer,
  hideTitle,
  className,
  variant,
}: ModalContentProps & { variant: "dialog" | "sheet" }) {
  // Radix warns unless a Description exists or aria-describedby is explicitly cleared.
  const describedBy = description ? {} : { "aria-describedby": undefined }
  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay className="overlay" />
      <RadixDialog.Content className={cn(variant, className)} {...describedBy}>
        <header className="modal__header">
          <div className="modal__heading">
            <RadixDialog.Title className={cn("modal__title", hideTitle && "sr-only")}>
              {title}
            </RadixDialog.Title>
            {description ? (
              <RadixDialog.Description className="modal__desc">
                {description}
              </RadixDialog.Description>
            ) : null}
          </div>
          <RadixDialog.Close asChild>
            <Button variant="ghost" size="icon-sm" aria-label={copy.common.close}>
              <X />
            </Button>
          </RadixDialog.Close>
        </header>
        <div className="modal__body">{children}</div>
        {footer ? <footer className="modal__footer">{footer}</footer> : null}
      </RadixDialog.Content>
    </RadixDialog.Portal>
  )
}

export interface DialogContentProps extends ModalContentProps {
  size?: DialogSize
}

/** Centered modal. Focus trap, inert background and Escape come from Radix. */
export function DialogContent({ size = "md", className, ...rest }: DialogContentProps) {
  return <ModalContent variant="dialog" className={cn(`dialog--${size}`, className)} {...rest} />
}

export interface SheetContentProps extends ModalContentProps {
  size?: "sm" | "md" | "lg"
  side?: "left" | "right"
}

/** Side panel sliding in from an edge — detail views that keep the list behind them. */
export function SheetContent({
  size = "md",
  side = "right",
  className,
  ...rest
}: SheetContentProps) {
  return (
    <ModalContent
      variant="sheet"
      className={cn(`sheet--${size}`, `sheet--${side}`, className)}
      {...rest}
    />
  )
}
