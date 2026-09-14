import { AlertDialog as RadixAlertDialog } from "radix-ui"
import { type ReactNode, useState } from "react"
import { copy } from "@/copy"
import { Button, type ButtonProps } from "./button"

export interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description: ReactNode
  confirmLabel?: ReactNode
  tone?: "danger" | "primary"
  /**
   * Awaited. If it rejects the dialog stays open so the operator can retry;
   * the failure itself is the caller's to report (mutations toast on error).
   */
  onConfirm: () => unknown
}

/**
 * Confirmation for destructive or irreversible actions (spec §12.2). Built on
 * Radix AlertDialog, so it cannot be dismissed by clicking outside.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = copy.common.confirm,
  tone = "danger",
  onConfirm,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false)
  const confirm = async () => {
    setBusy(true)
    try {
      await onConfirm()
      onOpenChange(false)
    } catch {
      // Reported by the caller; keeping the dialog open is the whole point.
    } finally {
      setBusy(false)
    }
  }
  return (
    <RadixAlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixAlertDialog.Portal>
        <RadixAlertDialog.Overlay className="overlay" />
        <RadixAlertDialog.Content className="dialog dialog--sm">
          <div className="modal__body modal__body--alert">
            <RadixAlertDialog.Title className="modal__title">{title}</RadixAlertDialog.Title>
            <RadixAlertDialog.Description className="modal__desc">
              {description}
            </RadixAlertDialog.Description>
          </div>
          <footer className="modal__footer">
            <RadixAlertDialog.Cancel asChild>
              <Button variant="ghost">{copy.common.cancel}</Button>
            </RadixAlertDialog.Cancel>
            <Button variant={tone} loading={busy} onClick={confirm}>
              {confirmLabel}
            </Button>
          </footer>
        </RadixAlertDialog.Content>
      </RadixAlertDialog.Portal>
    </RadixAlertDialog.Root>
  )
}

export interface ConfirmButtonProps extends Omit<ButtonProps, "onClick" | "title"> {
  title: ReactNode
  description: ReactNode
  confirmLabel?: ReactNode
  tone?: "danger" | "primary"
  onConfirm: () => unknown
}

/** A button that asks before it acts. */
export function ConfirmButton({
  title,
  description,
  confirmLabel,
  tone,
  onConfirm,
  children,
  ...button
}: ConfirmButtonProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button {...button} onClick={() => setOpen(true)}>
        {children}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        tone={tone}
        onConfirm={onConfirm}
      />
    </>
  )
}
